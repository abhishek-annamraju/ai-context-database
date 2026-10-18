/**
 * Offline semantic SQL compiler for Keyline Identity (B2B sales). Same contract as the
 * drilling compiler: every business rule is applied only when its fragment was lit for
 * the question; otherwise the schema-only reading is used and recorded as an assumption.
 */
import type { Catalog } from "../../engine/catalog";
import { Abstain, generic, inList, lit, parsePeriod, runHandlers, type CompileContext, type CompileResult, type Ctx, type Handler, type Period } from "../../engine/compile";

const AS_OF = "2024-09-30";
const OPEN = ["Discovery", "Evaluation", "Proposal", "Negotiation"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const repIds = (t: string) => [...new Set((t.match(/\bSR-\d{3}\b/gi) ?? []).map((s) => s.toUpperCase()))];
const where = (preds: string[]) => (preds.length ? ` WHERE ${preds.join(" AND ")}` : "");
const between = (col: string, p: { from: string; to: string }) => `${col} BETWEEN DATE '${p.from}' AND DATE '${p.to}'`;
const asOf = (x: Ctx) => x.p<{ as_of: string }>("fact.snapshot_date")?.as_of ?? AS_OF;
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Periods with fiscal quarters when the fiscal calendar is known; calendar quarters otherwise. */
function period(t: string, x: Ctx): Period | null {
  const since = t.match(new RegExp(`\\bsince (${MONTHS.join("|")}) (\\d{4})`));
  if (since) return { from: `${since[2]}-${pad(MONTHS.indexOf(since[1]) + 1)}-01`, to: asOf(x), label: since[0] };
  const qm = t.match(/\bq([1-4])\b/);
  if (qm) {
    const fc = x.p<{ start_month: number; fiscal_year: number }>("rule.fiscal_calendar");
    if (!fc) {
      x.assume("quarters read as calendar quarters");
      return parsePeriod(t);
    }
    const q = Number(qm[1]);
    const m0 = fc.start_month + 3 * (q - 1); // may run past December
    const y0 = fc.fiscal_year - 1 + Math.floor((m0 - 1) / 12);
    const m1 = ((m0 - 1) % 12) + 1;
    const end = m1 + 2, y1 = y0 + Math.floor((end - 1) / 12), m2 = ((end - 1) % 12) + 1;
    return { from: `${y0}-${pad(m1)}-01`, to: `${y1}-${pad(m2)}-${lastDay(y1, m2)}`, label: qm[0] };
  }
  return parsePeriod(t);
}

function dealsSource(x: Ctx): string {
  if (x.has("rule.distinct_deals") || x.has("exception.duplicate_deals")) {
    return "(SELECT DISTINCT ON (account_id, rep_id, created_date) * FROM deals ORDER BY account_id, rep_id, created_date, deal_id) d";
  }
  x.assume("counted deal rows");
  return "deals d";
}

function amountExpr(x: Ctx): string {
  const th = x.p<{ reps: string[]; factor: number }>("exception.thousands_reps");
  if (!th) {
    x.assume("all deal amounts assumed to be in dollars");
    return "d.amount_usd";
  }
  return `d.amount_usd * CASE WHEN d.rep_id IN ${inList(th.reps)} THEN ${th.factor} ELSE 1 END`;
}

function bookingsMode(t: string, x: Ctx): "exclude" | "include" {
  if (/including services|with services|total booked value|plus services/.test(t)) return "include";
  if (/\barr\b|excluding services|without services/.test(t)) return "exclude";
  const defs = x.all("metric.bookings");
  if (!defs.length) {
    x.assume("bookings = won amount as entered");
    return "exclude";
  }
  const modes = [...new Set(defs.map((d) => d.payload.services as string))];
  if (modes.length === 1) {
    x.used.add(defs[0].id);
    return modes[0] as "exclude" | "include";
  }
  const res = x.resolution("metric.bookings");
  const options = defs.map((d) => ({ id: d.id, scope: d.scope, label: `${d.scope ?? d.source_id}: ${d.payload.services} services` }));
  const personaScope = x.c.persona === "finance_analyst" ? "finance" : x.c.persona === "sales_leader" ? "sales" : null;
  const forPersona = defs.find((d) => d.scope === personaScope || (d.scope && d.scope === x.c.persona));
  if (!res && forPersona) {
    x.used.add(forPersona.id);
    return forPersona.payload.services as "exclude" | "include";
  }
  if (!res) {
    defs.forEach((d) => x.used.add(d.id));
    throw new Abstain("Two sources define bookings differently and the conflict is unresolved.", options.map((o) => `bookings (${o.label})`), { key: "metric.bookings", options });
  }
  if (res.mode === "prefer" && res.prefer) {
    const f = defs.find((d) => d.id === res.prefer)!;
    x.used.add(f.id);
    return f.payload.services as "exclude" | "include";
  }
  let scope: string | null = personaScope;
  if (/financ|board/.test(t)) scope = "finance";
  else if (/commission|comp\b/.test(t)) scope = "sales";
  else if (!scope && x.c.pinned?.bookings) scope = x.c.pinned.bookings === "with_services" ? "sales" : "finance";
  else if (!scope) scope = res.default_scope ?? null;
  const chosen = defs.find((d) => d.scope === scope) ?? defs.find((d) => d.scope === x.c.persona);
  if (!chosen) throw new Abstain("Bookings has a Finance and a Sales version. Which one do you mean?", options.map((o) => `bookings (${o.label})`), { key: "metric.bookings", options });
  x.used.add(chosen.id);
  return chosen.payload.services as "exclude" | "include";
}

/** Booked value per deal (needs reps r joined when a bundled-team exception is known). */
function bookedExpr(x: Ctx, mode: "exclude" | "include"): { expr: string; needsTeam: boolean } {
  const amt = amountExpr(x);
  const b = x.p<{ teams: string[] }>("exception.bundled_team");
  if (mode === "exclude") {
    if (!b) return { expr: amt, needsTeam: false };
    return { expr: `${amt} - CASE WHEN r.team IN ${inList(b.teams)} THEN d.services_usd ELSE 0 END`, needsTeam: true };
  }
  if (!b) {
    x.assume("added services_usd for every team");
    return { expr: `${amt} + d.services_usd`, needsTeam: false };
  }
  return { expr: `${amt} + CASE WHEN r.team IN ${inList(b.teams)} THEN 0 ELSE d.services_usd END`, needsTeam: true };
}

function segmentFilter(t: string, x: Ctx, cat: Catalog): string | null {
  const values = cat.byTable.deals.find((c) => c.name === "segment")?.values ?? [];
  const hit = values.filter((v) => new RegExp(`\\b${v.toLowerCase()}\\b`).test(t)).sort((a, b) => b.length - a.length)[0];
  if (!hit) return null;
  const alias = x.all("mapping.segment_alias").find((f) => (f.payload.values as string[]).includes(hit));
  if (alias) x.used.add(alias.id);
  else if (/\bsmb\b/.test(t)) x.assume(`only the literal segment name '${hit}'`);
  return `d.segment IN ${inList(alias ? (alias.payload.values as string[]) : [hit])}`;
}

function segmentGroup(x: Ctx): string {
  const alias = x.get("mapping.segment_alias");
  if (!alias) return "d.segment";
  const p = alias.payload as { values: string[]; current: string };
  return `CASE WHEN d.segment IN ${inList(p.values)} THEN ${lit(p.current)} ELSE d.segment END`;
}

type Group = "rep" | "team" | "type" | "source" | "segment" | null;
const groupOf = (t: string): Group =>
  /\b(by|each|per) rep\b|did each rep/.test(t) ? "rep"
    : /\b(by|each|per) team\b/.test(t) ? "team"
      : /of each type|\b(by|each|per) (deal )?type\b/.test(t) ? "type"
        : /\b(by|each|per) source\b|from each source/.test(t) ? "source"
          : /\b(by|each|per) segment\b/.test(t) ? "segment" : null;

function groupExpr(g: Group, x: Ctx): string | null {
  if (g === "rep") return "d.rep_id";
  if (g === "team") return "r.team";
  if (g === "type") return "d.deal_type";
  if (g === "segment") return segmentGroup(x);
  if (g === "source") {
    const nr = x.p<{ label: string }>("rule.null_source");
    return nr ? `COALESCE(d.source, ${lit(nr.label)})` : "d.source";
  }
  return null;
}

function livePipeline(x: Ctx): string {
  const st = x.p<{ stages: string[]; max_age_days: number }>("rule.stale_pipeline");
  if (!st) {
    x.assume("every deal in an open stage counted as pipeline");
    return `d.stage IN ${inList(OPEN)}`;
  }
  return `d.stage IN ${inList(st.stages)} AND EXISTS (SELECT 1 FROM stage_history h WHERE h.deal_id = d.deal_id AND h.entered_ts >= DATE '${asOf(x)}' - ${st.max_age_days})`;
}

// ------------------------------------------------------------------------------ families
function notStored(t: string, x: Ctx): string | null {
  if (/\bnps\b|net promoter/.test(t)) {
    const f = x.get("term.nps");
    throw new Abstain(f ? "NPS is not stored in the CRM tables (glossary)." : "I can't find NPS anywhere in the sources.", ["accounts by industry"]);
  }
  return null;
}

function quota(t: string, _raw: string, x: Ctx): string | null {
  if (/pipeline coverage|coverage/.test(t)) {
    const c = x.p<{ multiple: number }>("rule.pipeline_coverage");
    if (!c) throw new Abstain("I can't find the required pipeline coverage anywhere in the sources.", ["open pipeline amount by rep"]);
    const qc = x.p<{ per: number }>("mapping.quota_columns");
    const qq = qc ? `r.annual_quota_usd / ${qc.per}` : (x.assume("annual_quota_usd read as a quarterly quota"), "r.annual_quota_usd");
    return `SELECT r.rep_id FROM reps r LEFT JOIN (SELECT d.rep_id, SUM(${amountExpr(x)}) AS p FROM deals d WHERE ${livePipeline(x)} GROUP BY d.rep_id) p USING (rep_id) WHERE COALESCE(p.p, 0) < ${c.multiple} * ${qq}`;
  }
  if (!/hit (their )?quota|made (their )?quota|attainment/.test(t)) return null;
  const qc = x.p<{ per: number; definition: string }>("mapping.quota_columns");
  const qq = qc ? `r.annual_quota_usd / ${qc.per}` : (x.assume("annual_quota_usd read as a quarterly quota"), "r.annual_quota_usd");
  const mode = qc?.definition === "finance" ? "exclude" : bookingsMode(t, x);
  const { expr } = bookedExpr(x, mode);
  const p = period(t, x);
  const preds = ["d.stage = 'Closed Won'"];
  if (p) preds.push(between("d.close_date", p));
  return `SELECT r.rep_id FROM reps r JOIN (SELECT d.rep_id, SUM(${expr}) AS b FROM ${dealsSource(x)} JOIN reps r USING (rep_id)${where(preds)} GROUP BY d.rep_id) k USING (rep_id) WHERE k.b >= ${qq}`;
}

function bookings(t: string, raw: string, x: Ctx): string | null {
  if (!/booking|booked|\barr\b/.test(t)) return null;
  const mode = bookingsMode(t, x);
  const { expr, needsTeam } = bookedExpr(x, mode);
  const preds = ["d.stage = 'Closed Won'"];
  const p = period(t, x);
  if (p) preds.push(between("d.close_date", p));
  const reps = repIds(raw);
  if (reps.length) preds.push(`d.rep_id IN ${inList(reps)}`);
  const team = t.match(/\bfor the (strategic|enterprise|mid-market|smb) team\b/);
  if (team) preds.push(`r.team = ${lit(team[1] === "smb" ? "SMB" : team[1].replace(/(^|-)\w/g, (c) => c.toUpperCase()))}`);
  const g = groupOf(t);
  const grp = groupExpr(g, x);
  const join = needsTeam || g === "team" || team ? " JOIN reps r USING (rep_id)" : "";
  const from = `${dealsSource(x)}${join}`;
  if (grp) return `SELECT ${grp}, SUM(${expr}) FROM ${from}${where(preds)} GROUP BY ${g === "source" || g === "segment" ? "1" : grp}`;
  return `SELECT SUM(${expr}) FROM ${from}${where(preds)}`;
}

function winRate(t: string, _raw: string, x: Ctx): string | null {
  if (!/win rate/.test(t)) return null;
  const wr = x.p<{ denominator: string }>("term.win_rate");
  if (!wr) x.assume("win rate = won ÷ all deals");
  const den = wr?.denominator === "closed" ? "COUNT(*) FILTER (WHERE d.stage IN ('Closed Won', 'Closed Lost'))" : "COUNT(*)";
  const preds: string[] = [];
  const type = t.match(/\b(new logo|expansion|renewal)\b/);
  if (type) preds.push(`d.deal_type = ${lit(type[1].replace(/\b\w/g, (c) => c.toUpperCase()))}`);
  const p = period(t, x);
  if (p) preds.push(between("d.created_date", p));
  const g = groupOf(t);
  const grp = groupExpr(g, x);
  const from = `${dealsSource(x)}${g === "team" ? " JOIN reps r USING (rep_id)" : ""}`;
  const measure = `100.0 * COUNT(*) FILTER (WHERE d.stage = 'Closed Won') / ${den}`;
  if (grp) return `SELECT ${grp}, ${measure} FROM ${from}${where(preds)} GROUP BY ${g === "source" || g === "segment" ? "1" : grp}`;
  return `SELECT ${measure} FROM ${from}${where(preds)}`;
}

function quotes(t: string, _raw: string, x: Ctx): string | null {
  if (!/\bquotes?\b/.test(t)) return null;
  const current = x.has("rule.current_quote");
  if (!current) x.assume("every quote row counted, whatever its version");
  const src = current ? "(SELECT DISTINCT ON (quote_id) * FROM quotes ORDER BY quote_id, quote_version DESC) q" : "quotes q";
  const st = x.p<{ awaiting: string; signed: string }>("term.quote_status");
  if (/awaiting signature|waiting for signature|unsigned|not yet signed/.test(t)) {
    return `SELECT ${current ? "COUNT(*)" : "COUNT(DISTINCT q.quote_id)"} FROM ${src} WHERE q.status = ${lit(st?.awaiting ?? "Sent")}`;
  }
  if (/discount/.test(t)) return `SELECT AVG(q.discount_pct) FROM ${src}`;
  if (/net price|value|amount/.test(t)) {
    const signed = /signed/.test(t) ? ` WHERE q.status = ${lit(st?.signed ?? "Signed")}` : "";
    return `SELECT SUM(q.net_price_usd) FROM ${src}${signed}`;
  }
  return null;
}

function pipeline(t: string, _raw: string, x: Ctx): string | null {
  if (!/\bopen\b|pipeline/.test(t)) return null;
  const preds = [livePipeline(x)];
  const g = groupOf(t);
  const grp = groupExpr(g, x);
  const from = `deals d${g === "team" ? " JOIN reps r USING (rep_id)" : ""}`;
  const measure = /amount|value|\$/.test(t) ? `SUM(${amountExpr(x)})` : /how many|number|count/.test(t) ? "COUNT(*)" : null;
  if (!measure) return null;
  if (grp) return `SELECT ${grp}, ${measure} FROM ${from}${where(preds)} GROUP BY ${g === "source" || g === "segment" ? "1" : grp}`;
  return `SELECT ${measure} FROM ${from}${where(preds)}`;
}

function deals(t: string, raw: string, x: Ctx, cat: Catalog): string | null {
  if (!/\bdeals?\b/.test(t)) return null;
  const preds: string[] = [];
  let dateCol = "d.created_date";
  if (/\b(won|closed won)\b/.test(t)) (preds.push("d.stage = 'Closed Won'"), (dateCol = "d.close_date"));
  else if (/\b(lost|closed lost)\b/.test(t)) (preds.push("d.stage = 'Closed Lost'"), (dateCol = "d.close_date"));
  const type = t.match(/\b(new logo|expansion|renewal)\b/);
  if (type) preds.push(`d.deal_type = ${lit(type[1].replace(/\b\w/g, (c) => c.toUpperCase()))}`);
  const seg = segmentFilter(t, x, cat);
  if (seg) preds.push(seg);
  if (/unattributed|no attribution|without (a )?source/.test(t)) {
    const nr = x.p<{ label: string }>("rule.null_source");
    if (!nr) x.assume("looked for a literal 'Unattributed' source");
    preds.push(nr ? "d.source IS NULL" : "d.source = 'Unattributed'");
  }
  const reps = repIds(raw);
  if (reps.length) preds.push(`d.rep_id IN ${inList(reps)}`);
  const p = period(t, x);
  if (p) preds.push(/since /.test(p.label) ? `${dateCol} >= DATE '${p.from}'` : between(dateCol, p));
  const g = groupOf(t);
  let measure: string;
  if (/sales cycle|days to close/.test(t)) measure = "AVG(d.close_date - d.created_date)";
  else if (/services/.test(t)) measure = "SUM(d.services_usd)";
  else if (/deal amount|amount/.test(t)) measure = /total|sum/.test(t) ? `SUM(${amountExpr(x)})` : `AVG(${amountExpr(x)})`;
  else if (/how many|number of|count/.test(t)) measure = "COUNT(*)";
  else return null;
  const from = `${dealsSource(x)}${g === "team" ? " JOIN reps r USING (rep_id)" : ""}`;
  const sup = t.match(/\bwhich rep has the (lowest|highest)\b/);
  if (sup) return `SELECT d.rep_id FROM ${from}${where(preds)} GROUP BY d.rep_id ORDER BY ${measure} ${sup[1] === "lowest" ? "ASC" : "DESC"} LIMIT 1`;
  const grp = groupExpr(g, x);
  if (grp) return `SELECT ${grp}, ${measure} FROM ${from}${where(preds)} GROUP BY ${g === "source" || g === "segment" ? "1" : grp}`;
  return `SELECT ${measure} FROM ${from}${where(preds)}`;
}

const HANDLERS: [string, Handler][] = [
  ["not_stored", (t, _r, x) => notStored(t, x)],
  ["quota", quota],
  ["bookings", bookings],
  ["win_rate", winRate],
  ["quotes", quotes],
  ["pipeline", pipeline],
  ["deals", deals],
  ["generic", (t, r, x, cat) => generic(t, r, x, cat, ["keyline", "identity", "sales"])],
];

export function compileSales(question: string, cat: Catalog, context: CompileContext): CompileResult {
  return runHandlers(HANDLERS, question, cat, context);
}
