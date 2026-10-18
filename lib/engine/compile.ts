/**
 * Offline semantic SQL compiler (Step 7 without an LLM).
 *
 * Turns a question into Postgres SQL using two kinds of knowledge:
 *   1. the schema catalog (tables, columns, low-cardinality values) - what anyone could infer;
 *   2. the fragments that retrieval lit for this question - what the business means.
 *
 * Every business rule is applied only when its fragment is present in the context, so
 * accuracy rises and falls with what the context database knows. Without a fragment the
 * compiler falls back to the reading a schema-only analyst would make, and records that
 * assumption. When it cannot ground a question it abstains.
 */
import type { Catalog } from "./catalog";
import type { ConflictResolution, Fragment } from "./types";

export interface CompileContext {
  /** Lit fragments, best first. */
  fragments: Fragment[];
  resolutions: ConflictResolution[];
  persona?: string | null;
  /** Team definitions pinned in Step 1: term -> option id. */
  pinned?: Record<string, string>;
}

export interface Conflict { key: string; options: { id: string; scope: string | null; label: string }[] }
export type CompileResult =
  | { kind: "sql"; sql: string; family: string; used: string[]; assumptions: string[] }
  | { kind: "abstain"; reason: string; family: string; used: string[]; did_you_mean: string[]; conflict?: Conflict };

export class Ctx {
  used = new Set<string>();
  assumptions: string[] = [];
  constructor(public c: CompileContext) {}
  all(key: string): Fragment[] {
    const suppressed = this.c.fragments.filter((f) => f.key === "learned.suppress" && f.status === "active").map((f) => f.payload.suppress);
    if (suppressed.includes(key)) {
      this.c.fragments.filter((f) => f.key === "learned.suppress" && f.payload.suppress === key).forEach((f) => this.used.add(f.id));
      return [];
    }
    return this.c.fragments.filter((f) => f.key === key && f.status === "active");
  }
  get(key: string): Fragment | undefined {
    const f = this.all(key)[0];
    if (f) this.used.add(f.id);
    return f;
  }
  has(key: string): boolean {
    return !!this.get(key);
  }
  p<T = Record<string, unknown>>(key: string): T | undefined {
    return this.get(key)?.payload as T | undefined;
  }
  assume(s: string) {
    this.assumptions.push(s);
  }
  resolution(key: string) {
    return this.c.resolutions.find((r) => r.key === key);
  }
}

export class Abstain extends Error {
  constructor(public reason: string, public did_you_mean: string[] = [], public conflict?: Conflict) {
    super(reason);
  }
}

// ------------------------------------------------------------------------------ parsing helpers
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export interface Period { from: string; to: string; label: string }

export function parsePeriod(text: string): Period | null {
  const t = text.toLowerCase();
  const mon = `(${MONTHS.join("|")})`;
  let m = t.match(new RegExp(`(?:from\\s+)?(\\d{1,2})\\s*(?:to|-|–|until)\\s*(\\d{1,2})\\s+${mon}(?:\\s+(\\d{4}))?`));
  if (m) {
    const mo = MONTHS.indexOf(m[3]) + 1, y = Number(m[4] ?? 2024);
    return { from: `${y}-${pad(mo)}-${pad(+m[1])}`, to: `${y}-${pad(mo)}-${pad(+m[2])}`, label: m[0] };
  }
  m = t.match(/\bq([1-4])(?:\s+(\d{4}))?\b/);
  if (m) {
    const qn = +m[1], y = Number(m[2] ?? 2024), m0 = (qn - 1) * 3 + 1;
    return { from: `${y}-${pad(m0)}-01`, to: `${y}-${pad(m0 + 2)}-${lastDay(y, m0 + 2)}`, label: m[0] };
  }
  m = t.match(new RegExp(`\\b${mon}(?:\\s+(\\d{4}))?\\b`));
  if (m && !(m[1] === "may" && !m[2] && !/\bin may\b|\bof may\b|\bduring may\b/.test(t))) {
    const mo = MONTHS.indexOf(m[1]) + 1, y = Number(m[2] ?? 2024);
    return { from: `${y}-${pad(mo)}-01`, to: `${y}-${pad(mo)}-${lastDay(y, mo)}`, label: m[0] };
  }
  if (/\blast quarter\b/.test(t)) return { from: "2024-07-01", to: "2024-09-30", label: "last quarter" };
  if (/\blast month\b/.test(t)) return { from: "2024-09-01", to: "2024-09-30", label: "last month" };
  return null;
}

const rigIds = (t: string) => [...new Set((t.match(/\bR-\d{2}\b/gi) ?? []).map((s) => s.toUpperCase()))];
const wellboreIds = (t: string) => [...new Set((t.match(/\bW-\d{3}-(?:MB|ST\d)\b/gi) ?? []).map((s) => s.toUpperCase()))];
const wellIds = (t: string) => [...new Set((t.match(/\bW-\d{3}\b(?!-)/gi) ?? []).map((s) => s.toUpperCase()))];
export const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
export const inList = (xs: readonly string[]) => `(${xs.map(lit).join(", ")})`;
const has = (t: string, re: RegExp) => re.test(t);

const SENSOR_WORDS: [RegExp, string][] = [
  [/hook ?load/, "hookload"],
  [/standpipe|\bspp\b/, "standpipe_pressure"],
  [/torque/, "torque"],
  [/\bgas\b/, "gas"],
];
const sensorOf = (t: string) => SENSOR_WORDS.find(([re]) => re.test(t))?.[1] ?? null;

// ------------------------------------------------------------------------------ shared expressions
function depthExpr(x: Ctx, col: string, rigCol = "rig_id"): string {
  const mr = x.p<{ rigs: string[]; factor: number }>("exception.metric_rigs");
  if (!mr) return col;
  return `${col} * CASE WHEN ${rigCol} IN ${inList(mr.rigs)} THEN ${mr.factor} ELSE 1 END`;
}

function reportsSource(x: Ctx, alias = "d"): string {
  const dup = x.p<{ keys: string[] }>("exception.duplicate_reports");
  if (!dup) return `daily_reports ${alias}`;
  return `(SELECT DISTINCT ON (rig_id, report_date) * FROM daily_reports ORDER BY rig_id, report_date, report_id) ${alias}`;
}

function dayCount(x: Ctx, col = "report_date"): string {
  if (x.has("rule.distinct_report_days") || x.has("exception.duplicate_reports")) return `COUNT(DISTINCT ${col})`;
  x.assume("counted report rows as days");
  return "COUNT(*)";
}

function eventDateExpr(x: Ctx, col = "e.start_ts"): string {
  const rd = x.p<{ start_hour: number }>("rule.report_day");
  if (rd) return `(${col} - INTERVAL '${rd.start_hour} hours')::date`;
  x.assume("calendar days (midnight to midnight)");
  return `${col}::date`;
}

function costExpr(x: Ctx, mode: "exclude" | "include" | "raw"): string {
  if (mode === "raw") return "cost_usd";
  const ex = x.p<{ contractors: string[] }>("exception.mob_included");
  if (mode === "exclude") {
    if (!ex) {
      x.assume("assumed cost_usd excludes mobilisation for every contractor");
      return "cost_usd";
    }
    return `cost_usd - CASE WHEN contractor IN ${inList(ex.contractors)} THEN mobilisation_usd ELSE 0 END`;
  }
  if (!ex) {
    x.assume("added mobilisation_usd for every contractor");
    return "cost_usd + mobilisation_usd";
  }
  return `cost_usd + CASE WHEN contractor IN ${inList(ex.contractors)} THEN 0 ELSE mobilisation_usd END`;
}

// ------------------------------------------------------------------------------ families

const EVENT_RE = /\bnpt\b|non-productive|downtime|\bkicks?\b|stuck pipe|equipment failure|well control|waiting on (weather|materials)|\bwow\b|lost time/;

function npt(t: string, raw: string, x: Ctx, cat: Catalog): string | null {
  if (!EVENT_RE.test(t) || /percent|%|npt\s*%/.test(t) || /daily reports?/.test(t)) return null;
  const preds: string[] = [];
  if (/downtime|breakdown/.test(t)) {
    const d = x.p<{ categories: string[] }>("term.downtime");
    const vs = !d ? x.p<{ categories: { name: string; downtime: boolean }[] }>("value_set.npt_categories") : undefined;
    const cats = d?.categories ?? vs?.categories.filter((c) => c.downtime).map((c) => c.name);
    if (cats?.length) preds.push(`e.npt_category IN ${inList(cats)}`);
    else {
      x.assume("downtime read as all NPT");
      preds.push("e.event_type = 'NPT'");
    }
  } else if (/\bkicks?\b/.test(t)) {
    const k = x.p<{ column: string; value: string }>("term.kick");
    if (k) preds.push(`e.${k.column} = ${lit(k.value)}`);
    else {
      x.assume("kicks found by searching descriptions");
      preds.push("e.description ILIKE '%kick%'");
    }
  } else {
    const catCol = cat.byTable.events.find((c) => c.name === "npt_category");
    const val = catCol?.values?.find((v) => t.includes(v.toLowerCase()));
    if (val) preds.push(`e.npt_category = ${lit(val)}`);
    else preds.push("e.event_type = 'NPT'");
  }
  const rigs = rigIds(raw);
  if (rigs.length) preds.push(`e.rig_id IN ${inList(rigs)}`);
  const wbs = wellboreIds(raw);
  if (wbs.length) preds.push(`e.wellbore_id IN ${inList(wbs)}`);
  const period = parsePeriod(t);
  const perDay = /\b(each|per|by) (report )?day\b|\bdaily\b/.test(t);
  const dateE = period || perDay ? eventDateExpr(x) : "";
  if (period) preds.push(`${dateE} BETWEEN DATE '${period.from}' AND DATE '${period.to}'`);

  let group: string | null = null;
  let groupKey: string | null = null;
  if (/under review|unassigned/.test(t)) {
    const nr = x.p<{ label: string }>("rule.null_responsible");
    if (nr) preds.push("e.responsible_party IS NULL");
    else {
      x.assume("looked for a literal 'Under Review' value");
      preds.push("e.responsible_party = 'Under Review'");
    }
  } else if (/(caused|attributed|responsibility)\b.*\b(operator|contractor|service company)/.test(t)) {
    const who = t.match(/\b(operator|contractor|service company)\b(?!.*\b(operator|contractor|service company)\b)/)![1];
    preds.push(`e.responsible_party = ${lit(who.replace(/\b\w/g, (c) => c.toUpperCase()))}`);
  }
  if (/responsible party|by responsibility/.test(t)) {
    const nr = x.p<{ label: string }>("rule.null_responsible");
    group = nr ? `COALESCE(e.responsible_party, ${lit(nr.label)})` : "e.responsible_party";
    groupKey = "1";
  } else if (/\bby contractor|per contractor|each contractor/.test(t)) {
    const nbc = x.p<{ responsible: string }>("term.npt_by_contractor");
    if (nbc) preds.push(`e.responsible_party = ${lit(nbc.responsible)}`);
    else x.assume("NPT by contractor read as all NPT on each contractor's rigs");
    group = "r.contractor";
  } else if (/country/.test(t)) group = "r.country";
  else if (/offshore|\bland\b/.test(t)) {
    group = "CASE WHEN r.rig_type = 'Land' THEN 'Land' ELSE 'Offshore' END";
    groupKey = "1";
  } else if (perDay) {
    group = dateE;
    groupKey = "1";
  } else if (/\b(by|each|per|which)\s+rig\b/.test(t)) group = "rig_id";
  else if (/\b(by|each|per)\s+wellbore\b/.test(t)) group = "e.wellbore_id";
  else if (/\bby category\b/.test(t)) group = "e.npt_category";

  const measure = /hours?\b/.test(t) || (/\bmost\b/.test(t) && /downtime|npt/.test(t)) ? "SUM(e.duration_hr)" : "COUNT(*)";
  const from = "events e JOIN rigs r USING (rig_id)";
  const where = preds.length ? ` WHERE ${preds.join(" AND ")}` : "";
  if (/\bwhich rig\b.*\b(most|highest)\b/.test(t)) {
    return `SELECT rig_id FROM ${from}${where} GROUP BY rig_id ORDER BY ${measure} DESC LIMIT 1`;
  }
  if (group) return `SELECT ${group} AS grp, ${measure} AS value FROM ${from}${where} GROUP BY ${groupKey ?? group}`;
  return `SELECT ${measure} FROM ${from}${where}`;
}

function nptPercent(t: string, raw: string, x: Ctx): string | null {
  if (!/npt/.test(t) || !/percent|%/.test(t)) return null;
  const wb = wellboreIds(raw)[0];
  if (!wb) return null;
  if (x.has("metric.npt_pct")) {
    return `SELECT 100.0 * (SELECT SUM(duration_hr) FROM events WHERE wellbore_id = ${lit(wb)} AND event_type = 'NPT') / (24.0 * (SELECT ${dayCount(x)} FROM daily_reports WHERE wellbore_id = ${lit(wb)}))`;
  }
  x.assume("NPT % = NPT hours / (drilling + NPT hours) from daily reports");
  return `SELECT 100.0 * SUM(npt_hours) / SUM(drilling_hours + npt_hours) FROM daily_reports WHERE wellbore_id = ${lit(wb)}`;
}

function reports(t: string, raw: string, x: Ctx): string | null {
  const wb = wellboreIds(raw)[0];
  const rigs = rigIds(raw);
  const period = parsePeriod(t);
  const wherePeriod = (alias = "d") => (period ? `${alias}.report_date BETWEEN DATE '${period.from}' AND DATE '${period.to}'` : "");
  const and = (...p: string[]) => {
    const xs = p.filter(Boolean);
    return xs.length ? ` WHERE ${xs.join(" AND ")}` : "";
  };
  const rigFilter = rigs.length ? `d.rig_id IN ${inList(rigs)}` : "";

  if (/\bdays\b/.test(t) && /\bon wellbore|rig on|days on/.test(t) && wb) {
    return `SELECT ${dayCount(x, "d.report_date")} FROM daily_reports d${and(`d.wellbore_id = ${lit(wb)}`)}`;
  }
  if (/daily reports?\b.*\bfile|reports? (did|were) .*file|reports filed/.test(t)) {
    return `SELECT d.rig_id, ${dayCount(x, "d.report_date")} FROM daily_reports d${and(wherePeriod(), rigFilter)} GROUP BY d.rig_id`;
  }
  if (/footage|feet|\bft\b/.test(t) && wb) {
    const ft = x.p<{ from_kickoff: boolean }>("term.footage");
    if (!ft) x.assume("footage measured from surface");
    const kick = ft?.from_kickoff ? " - MAX(b.kickoff_md)" : "";
    return `SELECT MAX(${depthExpr(x, "d.md_end", "d.rig_id")})${kick} FROM daily_reports d JOIN wellbores b USING (wellbore_id)${and(`d.wellbore_id = ${lit(wb)}`)}`;
  }
  if (/deepest|maximum depth|max(imum)? md|deepest measured depth/.test(t)) {
    if (!x.has("exception.metric_rigs")) x.assume("all depths assumed to be in feet");
    const grp = /\b(each|by|per) rig\b/.test(t);
    return `SELECT ${grp ? "d.rig_id, " : ""}MAX(${depthExpr(x, "d.md_end", "d.rig_id")}) FROM daily_reports d${and(rigFilter)}${grp ? " GROUP BY d.rig_id" : ""}`;
  }
  if (/footage|feet|\bft\b/.test(t) && /drill/.test(t)) {
    if (!x.has("exception.metric_rigs")) x.assume("all depths assumed to be in feet");
    const grp = /\b(each|by|per) rig\b/.test(t);
    const src = reportsSource(x);
    return `SELECT ${grp ? "d.rig_id, " : ""}SUM(${depthExpr(x, "(d.md_end - d.md_start)", "d.rig_id")}) FROM ${src}${and(wherePeriod(), rigFilter)}${grp ? " GROUP BY d.rig_id" : ""}`;
  }
  if (/drilling hours/.test(t)) {
    const grp = /\b(each|by|per) rig\b/.test(t);
    return `SELECT ${grp ? "d.rig_id, " : ""}SUM(d.drilling_hours) FROM ${reportsSource(x)}${and(wherePeriod(), rigFilter)}${grp ? " GROUP BY d.rig_id" : ""}`;
  }
  return null;
}

function rop(t: string, raw: string, x: Ctx): string | null {
  if (!/\brop\b|rate of penetration/.test(t)) return null;
  const perRun = "(md_out_ft - md_in_ft) / drilling_hours";
  if (/\b(lowest|highest|slowest|fastest)\b/.test(t) && /bit run/.test(t)) {
    const dir = /lowest|slowest/.test(t) ? "ASC" : "DESC";
    return `SELECT bit_run_id FROM bit_runs WHERE drilling_hours > 0 ORDER BY ${perRun} ${dir} LIMIT 1`;
  }
  const weighted = !!x.p("metric.rop_average");
  if (!weighted) x.assume("average ROP = mean of per-run ROP");
  const agg = weighted ? "SUM(md_out_ft - md_in_ft) / SUM(drilling_hours)" : `AVG(${perRun})`;
  const rigs = rigIds(raw);
  const where = rigs.length ? ` WHERE rig_id IN ${inList(rigs)}` : "";
  if (/bit type/.test(t)) return `SELECT bit_type, ${agg} FROM bit_runs${where} GROUP BY bit_type`;
  if (/\b(each|by|per) rig\b/.test(t)) return `SELECT rig_id, ${agg} FROM bit_runs${where} GROUP BY rig_id`;
  return `SELECT ${agg} FROM bit_runs${where}`;
}

function sensors(t: string, raw: string, x: Ctx): string | null {
  if (!/sensor|reading|alarm|hook ?load|standpipe|torque|\bgas\b/.test(t)) return null;
  const sensor = sensorOf(t);
  const latest = x.has("rule.sensor_latest");
  const wb = wellboreIds(raw)[0];
  const latestSub = (filter: string) =>
    latest
      ? `(SELECT wellbore_id, sensor, value, ROW_NUMBER() OVER (PARTITION BY wellbore_id, sensor ORDER BY snap_ts DESC, snap_key DESC) AS rn FROM sensor_readings${filter}) t WHERE rn = 1`
      : `(SELECT DISTINCT ON (wellbore_id, sensor) wellbore_id, sensor, value FROM sensor_readings${filter ? filter + " AND" : " WHERE"} value IS NOT NULL ORDER BY wellbore_id, sensor, snap_ts DESC, snap_key) t WHERE true`;
  if (!latest) x.assume("latest = most recent non-null value");

  if (/no valid|invalid|fault|blank/.test(t)) {
    if (!latest) return "SELECT DISTINCT wellbore_id FROM sensor_readings WHERE value IS NULL";
    return `SELECT DISTINCT wellbore_id FROM ${latestSub("")} AND value IS NULL`;
  }
  if (/alarm|threshold/.test(t)) {
    if (!sensor) return null;
    const th = x.p<{ thresholds: Record<string, number> }>("value_set.alarm_thresholds");
    if (!th?.thresholds?.[sensor]) throw new Abstain(`I don't know the alarm threshold for ${sensor.replace("_", " ")}.`, [`latest ${sensor.replace("_", " ")} readings by wellbore`]);
    const body = `FROM ${latestSub(` WHERE sensor = ${lit(sensor)}`)} AND value > ${th.thresholds[sensor]}`;
    return /how many|number of|count/.test(t) ? `SELECT COUNT(*) ${body}` : `SELECT wellbore_id ${body}`;
  }
  if (/latest|current|last|most recent/.test(t) && sensor && wb) {
    if (latest) return `SELECT value FROM sensor_readings WHERE wellbore_id = ${lit(wb)} AND sensor = ${lit(sensor)} ORDER BY snap_ts DESC, snap_key DESC LIMIT 1`;
    return `SELECT value FROM sensor_readings WHERE wellbore_id = ${lit(wb)} AND sensor = ${lit(sensor)} AND value IS NOT NULL ORDER BY snap_ts DESC, snap_key LIMIT 1`;
  }
  return null;
}

function costs(t: string, raw: string, x: Ctx): string | null {
  if (!/cost|spend|mobili[sz]ation/.test(t) || /maintenance/.test(t)) return null;
  const wb = wellboreIds(raw)[0];
  const rigs = rigIds(raw);
  const explicit: "exclude" | "include" | null = /exclud|net of mob|without mob/.test(t) ? "exclude" : /includ/.test(t) ? "include" : null;

  if (/mobili[sz]ation cost|cost of mobili[sz]ation/.test(t) && wb && !/per foot/.test(t)) {
    return `SELECT SUM(mobilisation_usd) FROM jobs WHERE wellbore_id = ${lit(wb)}`;
  }
  if (/per foot|\/ ?ft|\$\/ft/.test(t)) {
    const mode = explicit ?? costPerFootMode(t, x);
    const ft = x.p<{ from_kickoff: boolean }>("term.footage");
    const kick = ft?.from_kickoff ? " - MAX(b.kickoff_md)" : "";
    const cost = costExpr(x, mode);
    if (wb) {
      return `SELECT (SELECT SUM(${cost}) FROM jobs WHERE wellbore_id = ${lit(wb)}) / (SELECT MAX(${depthExpr(x, "d.md_end", "d.rig_id")})${kick} FROM daily_reports d JOIN wellbores b USING (wellbore_id) WHERE d.wellbore_id = ${lit(wb)})`;
    }
    if (rigs.length || /each wellbore|by wellbore|per wellbore/.test(t)) {
      const rigW = rigs.length ? ` WHERE d.rig_id IN ${inList(rigs)}` : "";
      return `WITH c AS (SELECT wellbore_id, SUM(${cost}) AS cost FROM jobs GROUP BY 1), f AS (SELECT d.wellbore_id, MAX(${depthExpr(x, "d.md_end", "d.rig_id")})${kick} AS ft FROM daily_reports d JOIN wellbores b USING (wellbore_id)${rigW} GROUP BY 1) SELECT f.wellbore_id, c.cost / f.ft FROM f JOIN c USING (wellbore_id)`;
    }
    return null;
  }
  if (/spend|cost/.test(t) && /contractor/.test(t)) {
    return `SELECT contractor, SUM(${costExpr(x, explicit ?? "raw")}) FROM jobs GROUP BY contractor`;
  }
  if (/spend|cost/.test(t) && wb) return `SELECT SUM(${costExpr(x, explicit ?? "raw")}) FROM jobs WHERE wellbore_id = ${lit(wb)}`;
  return null;
}

function costPerFootMode(t: string, x: Ctx): "exclude" | "include" {
  const defs = x.all("metric.cost_per_foot");
  if (!defs.length) {
    x.assume("cost per foot = all job cost / footage, mobilisation not adjusted");
    return "exclude";
  }
  const modes = [...new Set(defs.map((d) => d.payload.mobilisation as string))];
  if (modes.length === 1) {
    x.used.add(defs[0].id);
    return modes[0] as "exclude" | "include";
  }
  const res = x.resolution("metric.cost_per_foot");
  const options = defs.map((d) => ({ id: d.id, scope: d.scope, label: `${d.scope ?? d.source_id}: ${d.payload.mobilisation} mobilisation` }));
  // Choosing who you are asking for is an explicit, per-question resolution.
  const personaScope = x.c.persona === "finance_analyst" ? "finance" : x.c.persona === "ops_manager" ? "ops" : null;
  const forPersona = defs.find((d) => d.scope === personaScope || (d.scope && d.scope === x.c.persona));
  if (!res && forPersona) {
    x.used.add(forPersona.id);
    return forPersona.payload.mobilisation as "exclude" | "include";
  }
  if (!res) {
    defs.forEach((d) => x.used.add(d.id));
    throw new Abstain(
      "Two sources define cost per foot differently and the conflict is unresolved.",
      options.map((o) => `cost per foot (${o.label})`),
      { key: "metric.cost_per_foot", options },
    );
  }
  let scope: string | null = null;
  if (/financ/.test(t)) scope = "finance";
  else if (/\bops\b|operations|benchmark/.test(t)) scope = "ops";
  else if (x.c.persona === "finance_analyst") scope = "finance";
  else if (x.c.persona === "ops_manager") scope = "ops";
  else if (x.c.pinned?.["cost per foot"]) scope = x.c.pinned["cost per foot"] === "incl_mob" ? "ops" : "finance";
  else scope = res.default_scope ?? null;
  if (res.mode === "prefer" && res.prefer) {
    const f = defs.find((d) => d.id === res.prefer)!;
    x.used.add(f.id);
    return f.payload.mobilisation as "exclude" | "include";
  }
  const chosen = defs.find((d) => d.scope === scope) ?? defs.find((d) => d.scope === x.c.persona);
  if (!chosen) {
    throw new Abstain("Cost per foot has a Finance and an Ops version. Which one do you mean?", options.map((o) => `cost per foot (${o.label})`), { key: "metric.cost_per_foot", options });
  }
  x.used.add(chosen.id);
  return chosen.payload.mobilisation as "exclude" | "include";
}

function wells(t: string, raw: string, x: Ctx, cat: Catalog): string | null {
  if (!/\bwells?\b/.test(t) || /wellbore/.test(t)) return null;
  if (/currently drilling|drilling (right )?now|active wells|wells are drilling/.test(t)) {
    const st = x.p<{ status: string; max_age_days: number }>("rule.stale_status");
    const asOf = (x.p<{ as_of: string }>("fact.snapshot_date")?.as_of) ?? "2024-09-30";
    const where = st
      ? `w.status = ${lit(st.status)} AND EXISTS (SELECT 1 FROM daily_reports d JOIN wellbores b USING (wellbore_id) WHERE b.well_id = w.well_id AND d.report_date >= DATE '${asOf}' - ${st.max_age_days})`
      : (x.assume("trusted wells.status as current"), "w.status = 'Drilling'");
    if (/country/.test(t)) return `SELECT w.country, COUNT(*) FROM wells w WHERE ${where} GROUP BY w.country`;
    if (/how many|number/.test(t)) return `SELECT COUNT(*) FROM wells w WHERE ${where}`;
    return `SELECT w.well_id FROM wells w WHERE ${where}`;
  }
  const fieldCol = cat.byTable.wells.find((c) => c.name === "field");
  const field = fieldCol?.values?.find((v) => t.includes(v.toLowerCase()));
  if (field) {
    const alias = x.all("mapping.field_alias").find((f) => (f.payload.values as string[]).includes(field));
    if (alias) x.used.add(alias.id);
    else x.assume(`only the literal field name '${field}'`);
    const values = alias ? (alias.payload.values as string[]) : [field];
    const spud = /spud/.test(t) ? " AND spud_date IS NOT NULL" : "";
    return `SELECT COUNT(*) FROM wells WHERE field IN ${inList(values)}${spud}`;
  }
  return null;
}

function plans(t: string, raw: string, x: Ctx): string | null {
  if (/(not (yet )?reached|short of|below).*(planned|target) (total )?depth|planned td/.test(t)) {
    if (!x.has("mapping.plan_columns")) x.assume("target_depth read as planned depth");
    const tol = x.p<{ ft: number }>("rule.depth_tolerance");
    const cmp = tol ? `< b.target_depth - ${tol.ft}` : "< b.target_depth";
    return `SELECT d.wellbore_id FROM daily_reports d JOIN wellbores b USING (wellbore_id) GROUP BY d.wellbore_id, b.target_depth HAVING MAX(${depthExpr(x, "d.md_end", "d.rig_id")}) ${cmp}`;
  }
  if (/longer than planned|over plan|over (their )?afe|exceed(ed)? (the )?plan/.test(t)) {
    if (!x.has("mapping.plan_columns")) throw new Abstain("I can't find where planned days are recorded.", ["days on well per wellbore"]);
    const days = dayCount(x, "d.report_date");
    const diff = /how many days|by how many/.test(t) ? `, ${days} - b.afe_days` : "";
    return `SELECT d.wellbore_id${diff} FROM daily_reports d JOIN wellbores b USING (wellbore_id) GROUP BY d.wellbore_id, b.afe_days HAVING ${days} > b.afe_days`;
  }
  return null;
}

function notStored(t: string, x: Ctx): string | null {
  if (/true vertical|\btvd\b/.test(t)) {
    const f = x.get("term.tvd");
    throw new Abstain(f ? "TVD is not stored in the operational tables (glossary)." : "I can't find TVD anywhere in the sources.", ["measured depth at TD", "planned total depth"]);
  }
  return null;
}

// ---- generic: answer from the schema when every content word is explained by it
const FUNCTION_WORDS = new Set(
  ("a an the of in on for by to and or is are was were be been what which who how many much per each every this that these those last " +
    "our we do did does with from at as have has it its me my show give list total all any there still currently used use using " +
    "operate operates run ran log logged drilled count number average mean avg highest lowest most least max min maximum minimum top " +
    "sum overall across between compared compare versus vs than more less status statuses have been s").split(" "),
);

function stem(w: string) {
  return w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
}

export function generic(t: string, raw: string, x: Ctx, cat: Catalog, extra: string[] = ["ridgeline"]): string | null {
  const skip = (w: string) => FUNCTION_WORDS.has(w) || extra.includes(w);
  const words = (t.match(/[a-z][a-z-]*/g) ?? []).filter((w) => !skip(w)).map(stem).filter((w) => !skip(w));
  // vocabulary from the schema
  const tableWords = new Map<string, string>();
  for (const tb of cat.tables) for (const w of tb.split("_")) tableWords.set(stem(w), tb);
  const colWords = new Map<string, { table: string; col: string }[]>();
  const valueHits: { table: string; col: string; value: string }[] = [];
  for (const c of cat.columns) {
    for (const w of c.name.split("_")) {
      const k = stem(w);
      if (!colWords.has(k)) colWords.set(k, []);
      colWords.get(k)!.push({ table: c.table, col: c.name });
    }
    for (const v of c.values ?? []) if (new RegExp(`\\b${v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)) valueHits.push({ table: c.table, col: c.name, value: v });
  }
  const valueWords = new Set(valueHits.flatMap((h) => h.value.toLowerCase().split(/\s+/).map(stem)));
  const unexplained = words.filter((w) => !tableWords.has(w) && !colWords.has(w) && !valueWords.has(w));
  if (unexplained.length) throw new Abstain(`I don't know what "${unexplained.join(", ")}" refers to in these sources.`);

  // pick the table: the one most of the question's words point at
  const score = new Map<string, number>();
  const bump = (tb: string, n: number) => score.set(tb, (score.get(tb) ?? 0) + n);
  for (const w of words) {
    if (tableWords.has(w)) bump(tableWords.get(w)!, 3);
    for (const c of colWords.get(w) ?? []) bump(c.table, 1);
  }
  for (const h of valueHits) bump(h.table, 4);
  const table = [...score.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!table) return null;
  const cols = cat.byTable[table];
  const colFor = (phrase: string) => {
    const ws = phrase.split(/\s+/).map(stem);
    return cols
      .map((c) => ({ c, n: ws.filter((w) => c.name.split("_").map(stem).includes(w)).length }))
      .filter((s) => s.n > 0)
      .sort((a, b) => b.n - a.n || a.c.name.length - b.c.name.length)[0]?.c;
  };
  const filters = valueHits.filter((h) => h.table === table).map((h) => `${h.col} = ${lit(h.value)}`);
  const where = filters.length ? ` WHERE ${[...new Set(filters)].join(" AND ")}` : "";
  const gm = t.match(/\b(?:by|per|in each|each|for each)\s+([a-z ]+?)(?:\?|$|,| in | for | across )/);
  const groupCol = gm ? colFor(gm[1]) : undefined;
  const numeric = (c: { type: string }) => /integer|double|numeric|bigint/.test(c.type);
  const entityId = cols.find((c) => c.name.endsWith("_id"))!;

  const sup = t.match(/\bwhich (\w+(?: \w+)?) (?:has|had|have|operates?|is) the (highest|lowest|most|largest|smallest) ([a-z ]+?)\??$/);
  if (sup) {
    const dir = /lowest|smallest/.test(sup[2]) ? "ASC" : "DESC";
    const subj = colFor(sup[1]);
    const measureCol = colFor(sup[3]);
    if (measureCol && numeric(measureCol)) return `SELECT ${entityId.name} FROM ${table}${where} ORDER BY ${measureCol.name} ${dir} LIMIT 1`;
    if (subj && subj.name !== entityId.name) return `SELECT ${subj.name} FROM ${table}${where} GROUP BY ${subj.name} ORDER BY COUNT(*) ${dir} LIMIT 1`;
    return null;
  }
  let measure = "COUNT(*)";
  const am = t.match(/\b(total|average|mean|sum of)\s+([a-z ]+?)(?:\s+by|\s+per|\s+for|\?|$)/);
  if (am) {
    const mc = cols.filter(numeric).find((c) => c === colFor(am[2])) ?? cols.filter(numeric).find((c) => am[2].split(" ").some((w) => c.name.includes(stem(w))));
    if (!mc) return null;
    measure = `${/average|mean/.test(am[1]) ? "AVG" : "SUM"}(${mc.name})`;
  } else if (!/how many|number of|count/.test(t)) return null;
  if (groupCol) return `SELECT ${groupCol.name}, ${measure} FROM ${table}${where} GROUP BY ${groupCol.name}`;
  return `SELECT ${measure} FROM ${table}${where}`;
}

export type Handler = (t: string, raw: string, x: Ctx, cat: Catalog) => string | null;

const HANDLERS: [string, Handler][] = [
  ["not_stored", (t, _r, x) => notStored(t, x)],
  ["npt_percent", (t, r, x) => nptPercent(t, r, x)],
  ["sensors", (t, r, x) => sensors(t, r, x)],
  ["costs", (t, r, x) => costs(t, r, x)],
  ["rop", (t, r, x) => rop(t, r, x)],
  ["plans", (t, r, x) => plans(t, r, x)],
  ["npt", npt],
  ["reports", (t, r, x) => reports(t, r, x)],
  ["wells", wells],
  ["generic", generic],
];

/** Drilling compiler (Ridgeline). Other domains bring their own handlers (lib/domains). */
export function compile(question: string, cat: Catalog, context: CompileContext): CompileResult {
  return runHandlers(HANDLERS, question, cat, context);
}

/** Try each question family in order; the first that produces SQL (or abstains) wins. */
export function runHandlers(handlers: [string, Handler][], question: string, cat: Catalog, context: CompileContext): CompileResult {
  const x = new Ctx(context);
  const raw = question.trim();
  const t = raw.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ");
  for (const [family, h] of handlers) {
    try {
      const sql = h(t, raw, x, cat);
      if (sql) return { kind: "sql", sql, family, used: [...x.used], assumptions: x.assumptions };
    } catch (e) {
      if (e instanceof Abstain) return { kind: "abstain", reason: e.reason, family, used: [...x.used], did_you_mean: e.did_you_mean, conflict: e.conflict };
      throw e;
    }
  }
  return { kind: "abstain", reason: "Not enough context to ground this question.", family: "none", used: [...x.used], did_you_mean: [] };
}
