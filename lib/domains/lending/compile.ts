/**
 * Offline semantic SQL compiler for NorthStar Lending. Same contract as the drilling
 * compiler: every business rule is applied only when its fragment was lit for the
 * question; otherwise the schema-only reading is used and recorded as an assumption.
 */
import type { Catalog } from "../../engine/catalog";
import { Abstain, generic, inList, lit, parsePeriod, runHandlers, type CompileContext, type CompileResult, type Ctx, type Handler } from "../../engine/compile";

const AS_OF = "2024-09-30";
const branchIds = (t: string) => [...new Set((t.match(/\bB-\d{2}\b/gi) ?? []).map((s) => s.toUpperCase()))];
const officerIds = (t: string) => [...new Set((t.match(/\bLO-\d{3}\b/gi) ?? []).map((s) => s.toUpperCase()))];
const where = (preds: string[]) => (preds.length ? ` WHERE ${preds.join(" AND ")}` : "");
const between = (col: string, p: { from: string; to: string }) => `${col} BETWEEN DATE '${p.from}' AND DATE '${p.to}'`;
const asOf = (x: Ctx) => x.p<{ as_of: string }>("fact.snapshot_date")?.as_of ?? AS_OF;
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

const CHANNELS: [RegExp, string][] = [[/\bbroker\b/, "Broker"], [/\bretail\b/, "Retail"], [/consumer direct/, "Consumer Direct"]];
const channelOf = (t: string) => CHANNELS.find(([re]) => re.test(t))?.[1] ?? null;

// ------------------------------------------------------------------------------ shared expressions
function appsSource(x: Ctx): string {
  if (x.has("rule.distinct_applications") || x.has("exception.duplicate_applications")) {
    return "(SELECT DISTINCT ON (borrower_ref, app_date) * FROM applications ORDER BY borrower_ref, app_date, app_id) a";
  }
  x.assume("counted application rows");
  return "applications a";
}

function amountExpr(x: Ctx): string {
  const th = x.p<{ branches: string[]; factor: number }>("exception.thousands_branches");
  if (!th) {
    x.assume("all loan amounts assumed to be in dollars");
    return "a.loan_amount";
  }
  return `a.loan_amount * CASE WHEN a.branch_id IN ${inList(th.branches)} THEN ${th.factor} ELSE 1 END`;
}

function revenueExpr(x: Ctx): string {
  const ex = x.p<{ investors: string[] }>("exception.all_in_investors");
  if (!ex) {
    x.assume("revenue = gain on sale + fee income for every investor");
    return "f.gain_on_sale_usd + f.fee_income_usd";
  }
  return `f.gain_on_sale_usd + CASE WHEN f.investor IN ${inList(ex.investors)} THEN 0 ELSE f.fee_income_usd END`;
}

function investorExpr(x: Ctx): string {
  const nr = x.p<{ label: string }>("rule.null_investor");
  return nr ? `COALESCE(f.investor, ${lit(nr.label)})` : "f.investor";
}

function productFilter(t: string, x: Ctx, cat: Catalog): string | null {
  const values = cat.byTable.applications.find((c) => c.name === "product")?.values ?? [];
  const hit = values.filter((v) => new RegExp(`\\b${v.toLowerCase()}\\b`).test(t)).sort((a, b) => b.length - a.length)[0];
  if (!hit) return null;
  const alias = x.all("mapping.product_alias").find((f) => (f.payload.values as string[]).includes(hit));
  if (alias) x.used.add(alias.id);
  else if (/conventional 30/.test(t)) x.assume(`only the literal product name '${hit}'`);
  return `a.product IN ${inList(alias ? (alias.payload.values as string[]) : [hit])}`;
}

const groupOf = (t: string): "branch" | "officer" | "channel" | "investor" | "reason" | "product" | null =>
  /\b(by|each|per) branch\b(?! b-\d)|branch(es)? (took|take)/.test(t) ? "branch"
    : /\b(by|each|per) loan officer\b/.test(t) ? "officer"
      : /\b(by|each|per) channel\b/.test(t) ? "channel"
        : /\b(by|each|per|to each) investor\b|each investor/.test(t) ? "investor"
          : /\b(each|by|per) reason\b/.test(t) ? "reason"
            : /\b(by|each|per) product\b/.test(t) ? "product" : null;

// ------------------------------------------------------------------------------ families
function notStored(t: string, x: Ctx): string | null {
  if (/\bdti\b|debt[- ]to[- ]income/.test(t)) {
    const f = x.get("term.dti");
    throw new Abstain(f ? "DTI is not stored in the reporting tables (glossary)." : "I can't find DTI anywhere in the sources.", ["FICO and LTV for the application"]);
  }
  return null;
}

function plans(t: string, _raw: string, x: Ctx): string | null {
  if (/monthly minimum|fewer loans than the minimum|below (the|their) minimum/.test(t)) {
    const m = x.p<{ min: number; status: string }>("rule.officer_minimum");
    if (!m) throw new Abstain("I can't find the loan officer minimum anywhere in the sources.", ["funded loans by loan officer"]);
    const p = parsePeriod(t) ?? { from: "2024-09-01", to: "2024-09-30" };
    return `SELECT COUNT(*) FROM loan_officers o WHERE o.status = ${lit(m.status)} AND (SELECT COUNT(*) FROM fundings f JOIN applications a USING (app_id) WHERE a.officer_id = o.officer_id AND ${between("f.funded_date", p)}) < ${m.min}`;
  }
  if (/behind (plan|target|pace)|below (plan|target)|under (plan|target)/.test(t)) {
    const pc = x.p<{ months: number; per: number }>("mapping.plan_columns");
    const target = pc ? `b.target_units * ${pc.months} / ${pc.per}.0` : (x.assume("target_units read as a year-to-date target"), "b.target_units");
    return `SELECT b.branch_id FROM branches b JOIN (SELECT a.branch_id, COUNT(*) AS n FROM fundings f JOIN applications a USING (app_id) GROUP BY a.branch_id) u USING (branch_id) WHERE u.n < ${target}`;
  }
  return null;
}

function marginMode(t: string, x: Ctx): boolean {
  if (/\bnet\b/.test(t)) return true;
  if (/\bgross\b/.test(t)) return false;
  const defs = x.all("metric.loan_margin");
  if (!defs.length) {
    x.assume("margin read as revenue minus origination cost");
    return true;
  }
  const modes = [...new Set(defs.map((d) => d.payload.net as boolean))];
  if (modes.length === 1) {
    x.used.add(defs[0].id);
    return modes[0];
  }
  const res = x.resolution("metric.loan_margin");
  const options = defs.map((d) => ({ id: d.id, scope: d.scope, label: `${d.scope ?? d.source_id}: ${d.payload.net ? "net of origination cost" : "gross"}` }));
  const personaScope = x.c.persona === "finance_analyst" ? "finance" : x.c.persona === "capital_markets" ? "capital_markets" : null;
  const forPersona = defs.find((d) => d.scope === personaScope || (d.scope && d.scope === x.c.persona));
  if (!res && forPersona) {
    x.used.add(forPersona.id);
    return forPersona.payload.net as boolean;
  }
  if (!res) {
    defs.forEach((d) => x.used.add(d.id));
    throw new Abstain("Two sources define loan margin differently and the conflict is unresolved.", options.map((o) => `loan margin (${o.label})`), { key: "metric.loan_margin", options });
  }
  if (res.mode === "prefer" && res.prefer) {
    const f = defs.find((d) => d.id === res.prefer)!;
    x.used.add(f.id);
    return f.payload.net as boolean;
  }
  let scope: string | null = personaScope;
  if (/financ/.test(t)) scope = "finance";
  else if (/capital markets|pricing/.test(t)) scope = "capital_markets";
  else if (!scope && x.c.pinned?.margin) scope = x.c.pinned.margin === "gross" ? "capital_markets" : "finance";
  else if (!scope) scope = res.default_scope ?? null;
  const chosen = defs.find((d) => d.scope === scope) ?? defs.find((d) => d.scope === x.c.persona);
  if (!chosen) throw new Abstain("Loan margin has a Finance and a Capital Markets version. Which one do you mean?", options.map((o) => `loan margin (${o.label})`), { key: "metric.loan_margin", options });
  x.used.add(chosen.id);
  return chosen.payload.net as boolean;
}

function money(t: string, raw: string, x: Ctx): string | null {
  const margin = /margin|\bbps\b|basis points|profitab/.test(t);
  if (!margin && !/revenue/.test(t)) return null;
  const preds: string[] = [];
  const period = parsePeriod(t);
  if (period) preds.push(between("f.funded_date", period));
  const bs = branchIds(raw);
  if (bs.length) preds.push(`a.branch_id IN ${inList(bs)}`);
  const ch = channelOf(t);
  if (ch && !/by channel/.test(t)) preds.push(`a.channel = ${lit(ch)}`);
  const g = groupOf(t);
  const needsApps = bs.length > 0 || (ch && !/by channel/.test(t)) || g === "branch" || g === "channel" || g === "officer" || g === "product";
  const from = needsApps ? "fundings f JOIN applications a USING (app_id)" : "fundings f";
  const rev = revenueExpr(x);
  let measure = `SUM(${rev})`;
  if (margin) {
    const net = marginMode(t, x);
    if (!x.has("rule.margin_weighted") && !x.has("metric.loan_margin")) x.assume("margin weighted by funded volume");
    measure = `10000.0 * SUM(${rev}${net ? " - f.orig_cost_usd" : ""}) / SUM(f.funded_amount)`;
  }
  const grp = g === "investor" ? investorExpr(x) : g === "branch" ? "a.branch_id" : g === "channel" ? "a.channel" : g === "officer" ? "a.officer_id" : g === "product" ? "a.product" : null;
  if (grp) return `SELECT ${grp}, ${measure} FROM ${from}${where(preds)} GROUP BY ${g === "investor" ? "1" : grp}`;
  return `SELECT ${measure} FROM ${from}${where(preds)}`;
}

function pullThrough(t: string, raw: string, x: Ctx): string | null {
  if (!/pull[- ]?through|lock[- ]to[- ]fund|conversion/.test(t)) return null;
  const pt = x.p<{ denominator: string }>("term.pull_through");
  const preds: string[] = [];
  const ch = channelOf(t);
  if (ch) preds.push(`a.channel = ${lit(ch)}`);
  const period = parsePeriod(t);
  if (period) preds.push(between("a.app_date", period));
  const bs = branchIds(raw);
  if (bs.length) preds.push(`a.branch_id IN ${inList(bs)}`);
  const g = groupOf(t);
  const grp = g === "branch" ? "a.branch_id" : g === "officer" ? "a.officer_id" : g === "channel" ? "a.channel" : g === "product" ? "a.product" : null;
  const sel = grp ? `${grp}, ` : "";
  const tail = grp ? ` GROUP BY ${grp}` : "";
  if (pt?.denominator === "locks") {
    return `SELECT ${sel}100.0 * COUNT(f.app_id) / COUNT(*) FROM applications a JOIN (SELECT DISTINCT app_id FROM rate_locks) l USING (app_id) LEFT JOIN fundings f USING (app_id)${where(preds)}${tail}`;
  }
  if (!pt) x.assume("pull-through = funded ÷ all applications");
  return `SELECT ${sel}100.0 * COUNT(*) FILTER (WHERE a.status = 'Funded') / COUNT(*) FROM applications a${where(preds)}${tail}`;
}

function locks(t: string, _raw: string, x: Ctx): string | null {
  if (!/\blocks?\b/.test(t)) return null;
  const current = x.has("rule.current_lock");
  if (!current) x.assume("any lock row counts, whatever its version");
  const src = current ? "(SELECT DISTINCT ON (lock_id) * FROM rate_locks ORDER BY lock_id, lock_seq DESC) l" : "rate_locks l";
  if (/extended|extension/.test(t)) {
    const ext = x.p<{ status: string }>("term.lock_extension");
    if (!ext) x.assume("an extension is any version after the first");
    return `SELECT COUNT(DISTINCT l.lock_id) FROM rate_locks l WHERE ${ext ? `l.lock_status = ${lit(ext.status)} AND ` : ""}l.lock_seq > 1`;
  }
  const preds = ["l.lock_status = 'Locked'"];
  const nd = t.match(/next (\d+) days/);
  if (nd) {
    const d = asOf(x);
    preds.push(`l.expiry_date BETWEEN DATE '${addDays(d, 1)}' AND DATE '${addDays(d, Number(nd[1]))}'`);
  } else if (!/active|currently|open|still locked/.test(t)) return null;
  if (/which applications|list/.test(t)) return `SELECT ${current ? "" : "DISTINCT "}l.app_id FROM ${src}${where(preds)}`;
  return `SELECT ${current ? "COUNT(*)" : "COUNT(DISTINCT l.lock_id)"} FROM ${src}${where(preds)}`;
}

function pipeline(t: string, raw: string, x: Ctx): string | null {
  if (!/in process|active pipeline|pipeline/.test(t)) return null;
  const st = x.p<{ status: string; max_age_days: number }>("rule.stale_pipeline");
  const preds = [st
    ? `a.status = ${lit(st.status)} AND EXISTS (SELECT 1 FROM milestones m WHERE m.app_id = a.app_id AND m.entered_ts >= DATE '${asOf(x)}' - ${st.max_age_days})`
    : (x.assume("trusted applications.status as current"), "a.status = 'In Process'")];
  const bs = branchIds(raw);
  if (bs.length) preds.push(`a.branch_id IN ${inList(bs)}`);
  const g = groupOf(t);
  const grp = g === "branch" ? "a.branch_id" : g === "officer" ? "a.officer_id" : g === "channel" ? "a.channel" : null;
  if (grp) return `SELECT ${grp}, COUNT(*) FROM applications a${where(preds)} GROUP BY ${grp}`;
  return `SELECT COUNT(*) FROM applications a${where(preds)}`;
}

const MILESTONE_WORDS: [RegExp, string][] = [
  [/clear to close/, "Clear to Close"], [/conditional approval/, "Conditional Approval"], [/underwriting/, "Underwriting"], [/\bprocessing\b/, "Processing"],
];

function milestones(t: string, _raw: string, x: Ctx): string | null {
  const ms = MILESTONE_WORDS.find(([re]) => re.test(t))?.[1];
  if (!ms) return null;
  const bd = x.p<{ offset_hours: number }>("rule.business_day");
  const day = bd ? `(m.entered_ts - INTERVAL '${bd.offset_hours} hours')::date` : (x.assume("calendar days in UTC"), "m.entered_ts::date");
  const preds = [`m.milestone = ${lit(ms)}`];
  const period = parsePeriod(t);
  if (period) preds.push(between(day, period));
  if (/\b(each|per|by) (business )?day\b|\bdaily\b/.test(t)) return `SELECT ${day}, COUNT(*) FROM milestones m${where(preds)} GROUP BY 1`;
  return `SELECT COUNT(*) FROM milestones m${where(preds)}`;
}

function fundings(t: string, raw: string, x: Ctx, cat: Catalog): string | null {
  if (!/\bfunded\b|\bfunding\b|investor|portfolio/.test(t)) return null;
  if (/application/.test(t) && !/application to funding|from application/.test(t)) return null;
  if (/held in portfolio|in portfolio|portfolio loans/.test(t) && !/each investor|by investor/.test(t)) {
    const nr = x.p<{ label: string }>("rule.null_investor");
    if (!nr) x.assume("looked for a literal 'Portfolio' investor");
    return `SELECT COUNT(*) FROM fundings WHERE ${nr ? "investor IS NULL" : "investor = 'Portfolio'"}`;
  }
  const preds: string[] = [];
  const period = parsePeriod(t);
  if (period) preds.push(between("f.funded_date", period));
  const prod = productFilter(t, x, cat);
  if (prod) preds.push(prod);
  const bs = branchIds(raw);
  if (bs.length) preds.push(`a.branch_id IN ${inList(bs)}`);
  const os = officerIds(raw);
  if (os.length) preds.push(`a.officer_id IN ${inList(os)}`);
  const g = groupOf(t);
  let measure: string;
  if (/days from application|application to funding|cycle time/.test(t)) measure = "AVG(f.funded_date - a.app_date)";
  else if (/average fico|fico/.test(t)) measure = "AVG(a.fico)";
  else if (/volume|amount|dollars/.test(t)) measure = "SUM(f.funded_amount)";
  else if (/how many|number of|count/.test(t)) measure = "COUNT(*)";
  else return null;
  const needsApps = preds.some((p) => p.startsWith("a.")) || measure.includes("a.") || (g !== null && g !== "investor");
  const from = needsApps ? "fundings f JOIN applications a USING (app_id)" : "fundings f";
  const grp = g === "investor" ? investorExpr(x) : g === "branch" ? "a.branch_id" : g === "channel" ? "a.channel" : g === "officer" ? "a.officer_id" : g === "product" ? "a.product" : null;
  if (grp) return `SELECT ${grp}, ${measure} FROM ${from}${where(preds)} GROUP BY ${g === "investor" ? "1" : grp}`;
  return `SELECT ${measure} FROM ${from}${where(preds)}`;
}

function applications(t: string, raw: string, x: Ctx, cat: Catalog): string | null {
  if (!/application|loan amount/.test(t)) return null;
  const preds: string[] = [];
  const ch = channelOf(t);
  if (ch) preds.push(`a.channel = ${lit(ch)}`);
  const prod = productFilter(t, x, cat);
  if (prod) preds.push(prod);
  if (/\bdenied\b/.test(t)) preds.push("a.status = 'Denied'");
  else if (/withdrawn|withdrew/.test(t)) preds.push("a.status = 'Withdrawn'");
  const bs = branchIds(raw);
  if (bs.length) preds.push(`a.branch_id IN ${inList(bs)}`);
  const period = parsePeriod(t);
  if (period) preds.push(between("a.app_date", period));
  const g = groupOf(t);
  const grp = g === "branch" ? "a.branch_id" : g === "officer" ? "a.officer_id" : g === "channel" ? "a.channel" : g === "reason" ? "a.withdraw_reason" : g === "product" ? "a.product" : null;
  let measure: string;
  if (/loan amount/.test(t)) {
    const amt = amountExpr(x);
    measure = /total|sum/.test(t) ? `SUM(${amt})` : `AVG(${amt})`;
  } else if (/how many|number of|count/.test(t)) measure = "COUNT(*)";
  else return null;
  const src = appsSource(x);
  const sup = t.match(/\bwhich branch has the (lowest|highest)\b/);
  if (sup) return `SELECT a.branch_id FROM ${src}${where(preds)} GROUP BY a.branch_id ORDER BY ${measure} ${sup[1] === "lowest" ? "ASC" : "DESC"} LIMIT 1`;
  if (grp) return `SELECT ${grp}, ${measure} FROM ${src}${where(preds)} GROUP BY ${grp}`;
  return `SELECT ${measure} FROM ${src}${where(preds)}`;
}

const HANDLERS: [string, Handler][] = [
  ["not_stored", (t, _r, x) => notStored(t, x)],
  ["plans", plans],
  ["money", money],
  ["pull_through", pullThrough],
  ["locks", locks],
  ["pipeline", pipeline],
  ["milestones", milestones],
  ["fundings", fundings],
  ["applications", applications],
  ["generic", (t, r, x, cat) => generic(t, r, x, cat, ["northstar", "lending", "nsl"])],
];

export function compileLending(question: string, cat: Catalog, context: CompileContext): CompileResult {
  return runHandlers(HANDLERS, question, cat, context);
}
