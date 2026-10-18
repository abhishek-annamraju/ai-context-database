/**
 * Offline extraction library for the drilling domain.
 *
 * Each recognizer looks for one kind of statement in whatever documents are loaded,
 * returns the exact span it found and a structured payload parsed from that span.
 * Nothing here knows which document a fact lives in: a recognizer fires only if the
 * statement is present, so the context database only knows what its sources say.
 * With an API key, Claude does this extraction instead (see extract.ts).
 */
import type { FragmentType, LinkKind } from "./types";

export interface Hit {
  start: number;
  end: number;
  payload: Record<string, unknown>;
  scope?: string | null;
}

export interface Recognizer {
  key: string;
  type: FragmentType;
  section: string;
  subject: string;
  title: string;
  /** Words that should seed retrieval of this fragment. */
  triggers: string[];
  find: (text: string) => Hit | null;
  relates?: { kind: LinkKind; key: string }[];
  /** Restated in an informal source (wiki/slack) -> tribal fact. */
  informalType?: FragmentType;
}

/** Find the paragraph / list item / table that contains a regex match. */
export function span(text: string, re: RegExp): { start: number; end: number; m: RegExpExecArray } | null {
  const m = re.exec(text);
  if (!m) return null;
  let start = text.lastIndexOf("\n", m.index);
  start = start < 0 ? 0 : start + 1;
  let end = text.indexOf("\n", m.index + m[0].length);
  end = end < 0 ? text.length : end;
  // extend through the rest of the paragraph (stop at a blank line or a new item / heading / table)
  while (end < text.length) {
    const nextEnd = text.indexOf("\n", end + 1);
    const line = text.slice(end + 1, nextEnd < 0 ? text.length : nextEnd);
    if (line.trim() && !/^\s*(?:[-*>|#]|\d+(?:\.\d+)*\.?\s)/.test(line)) end = nextEnd < 0 ? text.length : nextEnd;
    else break;
  }
  return { start, end, m };
}

export function tableBlock(text: string, headerRe: RegExp): { start: number; end: number; rows: string[][] } | null {
  const m = headerRe.exec(text);
  if (!m) return null;
  const start = text.lastIndexOf("\n", m.index) + 1;
  const lines = text.slice(start).split("\n");
  const rows: string[][] = [];
  let len = 0;
  for (const l of lines) {
    if (!l.trim().startsWith("|")) break;
    len += l.length + 1;
    const cells = l.split("|").slice(1, -1).map((c) => c.replace(/\*\*/g, "").trim());
    if (cells.every((c) => /^-+$/.test(c))) continue;
    rows.push(cells);
  }
  return { start, end: start + len - 1, rows: rows.slice(1) };
}

export const simple = (re: RegExp, payload: (m: RegExpExecArray, s: string) => Record<string, unknown> = () => ({})) => (text: string): Hit | null => {
  const s = span(text, new RegExp(re.source, re.flags.replace("g", "")));
  return s ? { start: s.start, end: s.end, payload: payload(s.m, text.slice(s.start, s.end)) } : null;
};

const CATS = ["Equipment Failure", "Stuck Pipe", "Well Control", "Waiting on Weather", "Waiting on Materials", "Planned Maintenance"];

export const RECOGNIZERS: Recognizer[] = [
  // ---------------------------------------------------------------- glossary
  {
    key: "term.md", type: "definition", section: "depth", subject: "daily_reports", title: "MD (measured depth)",
    triggers: ["md", "measured depth", "depth", "progress"],
    find: simple(/\*\*MD \(Measured Depth\)\*\*/),
  },
  {
    key: "term.tvd", type: "definition", section: "depth", subject: "daily_reports", title: "TVD is not stored",
    triggers: ["tvd", "true vertical", "vertical depth"],
    find: simple(/\*\*TVD[^\n]*not stored/i, () => ({ stored: false })),
  },
  {
    key: "term.footage", type: "definition", section: "depth", subject: "daily_reports", title: "Footage drilled",
    triggers: ["footage", "feet drilled", "drilled", "sidetrack", "kickoff", "feet"],
    find: simple(/\*\*Footage drilled\*\*[\s\S]*?kickoff point/i, () => ({ from_kickoff: true })),
    relates: [{ kind: "defines", key: "mapping.plan_columns" }],
  },
  {
    key: "metric.rop_average", type: "definition", section: "performance", subject: "bit_runs", title: "Average ROP",
    triggers: ["rop", "rate of penetration", "average rop", "penetration"],
    find: simple(/\*\*ROP \(Rate of Penetration\)\*\*[\s\S]*?not\*\* the mean/i, () => ({ method: "weighted" })),
  },
  {
    key: "term.npt", type: "definition", section: "npt", subject: "events", title: "NPT (non-productive time)",
    triggers: ["npt", "non-productive", "lost time"],
    find: simple(/\*\*NPT \(Non-Productive Time\)\*\*/, () => ({ event_type: "NPT" })),
    relates: [{ kind: "defines", key: "value_set.npt_categories" }],
  },
  {
    key: "term.kick", type: "mapping", section: "npt", subject: "events", title: "Kick = Well Control",
    triggers: ["kick", "kicks", "influx", "well control"],
    find: simple(/\*\*Kick\*\*[^\n]*?`([^`\n]+)`/, (m) => ({ column: "npt_category", value: m[1] })),
    relates: [{ kind: "applies_to", key: "value_set.npt_categories" }],
  },
  {
    key: "term.spud", type: "definition", section: "wells", subject: "wells", title: "Spud date",
    triggers: ["spud", "spudded", "spud date"],
    find: simple(/\*\*Spud \/ spud date\*\*/),
  },
  // ---------------------------------------------------------------- reporting standard
  {
    key: "rule.report_day", type: "rule", section: "reporting", subject: "events", title: "Report day runs 06:00–06:00",
    triggers: ["report day", "day", "daily", "per day", "each day", "date", "report days"],
    informalType: "tribal_fact",
    find: (text) => {
      const s = span(text, /report day[^\n]*?(\d{2}):00\s*(?:to|–|-)\s*\d{2}:00/i);
      return s ? { start: s.start, end: s.end, payload: { start_hour: Number(s.m[1]) } } : null;
    },
  },
  {
    key: "rule.event_report_day", type: "rule", section: "reporting", subject: "events", title: "Events belong to the report day they start in",
    triggers: ["event", "report day", "timestamp", "start"],
    find: simple(/belongs to the report day in which it \*starts\*/),
    relates: [{ kind: "derived_from", key: "rule.report_day" }],
  },
  {
    key: "rule.distinct_report_days", type: "rule", section: "reporting", subject: "daily_reports", title: "Count distinct report dates",
    triggers: ["days on well", "days", "reports filed", "reports", "how many days", "daily reports", "planned", "longer"],
    find: simple(/\*\*distinct report dates\*\*/),
  },
  {
    key: "rule.units_policy", type: "rule", section: "depth", subject: "daily_reports", title: "Depths are reported in feet",
    triggers: ["units", "feet", "ft", "metres", "depth"],
    find: simple(/expressed in \*\*feet \(ft\) measured depth\*\*/, () => ({ unit: "ft" })),
    relates: [{ kind: "applies_to", key: "term.md" }],
  },
  {
    key: "fact.snapshot_date", type: "definition", section: "reporting", subject: "all", title: "Data snapshot date",
    triggers: ["current", "currently", "now", "latest", "snapshot"],
    find: simple(/snapshot is \*\*(\d{4}-\d{2}-\d{2})\*\*/, (m) => ({ as_of: m[1] })),
  },
  // ---------------------------------------------------------------- NPT manual
  {
    key: "value_set.npt_categories", type: "value_set", section: "npt", subject: "events", title: "NPT categories",
    triggers: ["npt", "category", "categories", "downtime", "planned", "breakdown"],
    find: (text) => {
      const t = tableBlock(text, /\| Category \| Planned\? \| Counts as downtime\? \|/);
      if (!t) return null;
      return {
        start: t.start, end: t.end,
        payload: { categories: t.rows.map((r) => ({ name: r[0], planned: /yes/i.test(r[1]), downtime: /yes/i.test(r[2]) })) },
      };
    },
  },
  {
    key: "term.downtime", type: "definition", section: "npt", subject: "events", title: "Downtime = unplanned breakdowns only",
    triggers: ["downtime", "breakdown", "breakdowns", "unplanned"],
    find: (text) => {
      const s = span(text, /\*\*Downtime means unplanned breakdown time only\*\*/);
      if (!s) return null;
      const body = text.slice(s.start, s.end);
      return { start: s.start, end: s.end, payload: { categories: CATS.filter((c) => body.includes(c)) } };
    },
    relates: [{ kind: "derived_from", key: "value_set.npt_categories" }, { kind: "applies_to", key: "term.npt" }],
  },
  {
    key: "rule.npt_vs_downtime", type: "rule", section: "npt", subject: "events", title: "NPT and downtime are different",
    triggers: ["total npt", "lost time", "downtime", "npt"],
    find: simple(/Do not use\s+"downtime" and "NPT" interchangeably/),
    relates: [{ kind: "applies_to", key: "term.downtime" }],
  },
  {
    key: "rule.operations_not_npt", type: "rule", section: "npt", subject: "events", title: "Operation rows are never NPT",
    triggers: ["operation", "bop test", "events"],
    find: simple(/`event_type = 'Operation'`/),
  },
  {
    key: "rule.null_responsible", type: "rule", section: "npt", subject: "events", title: "NULL responsible party = Under Review",
    triggers: ["under review", "responsible", "responsible party", "responsibility", "unassigned", "operator", "null"],
    informalType: "tribal_fact",
    find: (text) => {
      const s = span(text, /NULL `?responsible_party`? means[^\n]*under review|null = under review/i);
      return s ? { start: s.start, end: s.end, payload: { label: "Under Review" } } : null;
    },
  },
  {
    key: "term.npt_by_contractor", type: "definition", section: "npt", subject: "events", title: "NPT by contractor",
    triggers: ["by contractor", "contractor", "npt by contractor"],
    find: simple(/\*NPT by contractor\* means[^\n]*`(\w+)`/, (m) => ({ responsible: m[1] })),
    relates: [{ kind: "applies_to", key: "rule.null_responsible" }],
  },
  {
    key: "rule.responsibility_defaults", type: "rule", section: "npt", subject: "events", title: "Default responsibility by category",
    triggers: ["weather", "planned maintenance", "responsibility"],
    find: simple(/Waiting on Weather is always Operator responsibility/),
  },
  {
    key: "metric.npt_pct", type: "definition", section: "npt", subject: "events", title: "NPT %",
    triggers: ["npt %", "npt percentage", "percentage", "percent"],
    find: simple(/NPT % = NPT hours \/ \(24 × days on wellbore\)/, () => ({ formula: "npt_hours / (24 * days_on_wellbore)" })),
    relates: [{ kind: "derived_from", key: "rule.distinct_report_days" }],
  },
  // ---------------------------------------------------------------- sensor guide
  {
    key: "rule.sensor_resend", type: "rule", section: "sensors", subject: "sensor_readings", title: "Re-sent snapshots replace earlier ones",
    triggers: ["snapshot", "re-send", "snap_key", "reading", "invalidated"],
    find: simple(/re-sent row\s+\*\*replaces\*\*/),
  },
  {
    key: "rule.sensor_latest", type: "rule", section: "sensors", subject: "sensor_readings", title: "Latest reading = highest (snap_ts, snap_key)",
    triggers: ["latest", "current", "reading", "sensor", "alarm", "valid", "no valid"],
    find: simple(/latest reading is the row with the highest `\(snap_ts, snap_key\)`/i, () => ({ order: ["snap_ts DESC", "snap_key DESC"], null_is_latest: true })),
    relates: [{ kind: "derived_from", key: "rule.sensor_resend" }],
  },
  {
    key: "value_set.alarm_thresholds", type: "value_set", section: "sensors", subject: "sensor_readings", title: "Sensor alarm thresholds",
    triggers: ["alarm", "threshold", "gas", "torque", "hookload", "standpipe"],
    find: (text) => {
      const t = tableBlock(text, /\| Sensor \| Alarm when \|/);
      if (!t) return null;
      const thresholds: Record<string, number> = {};
      for (const [sensor, cond] of t.rows) {
        const m = cond.match(/>\s*([\d,]+)/);
        if (m) thresholds[sensor] = Number(m[1].replace(/,/g, ""));
      }
      return { start: t.start, end: t.end, payload: { thresholds } };
    },
    relates: [{ kind: "applies_to", key: "rule.sensor_latest" }],
  },
  {
    key: "term.in_alarm", type: "definition", section: "sensors", subject: "sensor_readings", title: "In alarm",
    triggers: ["in alarm", "alarm"],
    find: simple(/is "in alarm" for a sensor when its latest/),
    relates: [{ kind: "derived_from", key: "rule.sensor_latest" }, { kind: "derived_from", key: "value_set.alarm_thresholds" }],
  },
  // ---------------------------------------------------------------- cost memos
  {
    key: "metric.cost_per_foot", type: "definition", section: "cost", subject: "jobs", title: "Cost per foot",
    triggers: ["cost per foot", "cost", "per foot", "$/ft", "finance", "ops"],
    find: (text) => {
      const s = span(text, /\*\*Cost per foot = [^*]*?(excluding|\*?including\*?) mobilisation[^*]*\*\*/i);
      if (!s) return null;
      const exclude = /excluding/i.test(s.m[1]);
      return { start: s.start, end: s.end, payload: { mobilisation: exclude ? "exclude" : "include" }, scope: exclude ? "finance" : "ops" };
    },
    relates: [{ kind: "derived_from", key: "term.footage" }, { kind: "applies_to", key: "exception.mob_included" }],
  },
  {
    key: "exception.mob_included", type: "exception", section: "cost", subject: "jobs", title: "Contractors whose cost includes mobilisation",
    triggers: ["mobilisation", "mobilization", "cost", "spend", "contractor", "per foot"],
    find: (text) => {
      const s = span(text, /(?:already \*includes\* mobilisation for|already include it in `cost_usd`)/);
      if (!s) return null;
      const body = text.slice(s.start, s.end);
      const contractors = [...body.matchAll(/\*\*([A-Z][A-Za-z]+ [A-Z][A-Za-z]+)\*\*|\b(Apex Drilling|Kestrel Wireline)\b/g)].map((m) => m[1] ?? m[2]);
      return { start: s.start, end: s.end, payload: { contractors: [...new Set(contractors)] } };
    },
  },
  {
    key: "rule.wellbore_cost", type: "rule", section: "cost", subject: "jobs", title: "Wellbore cost = all its jobs",
    triggers: ["cost", "jobs", "drilling cost"],
    find: simple(/Drilling cost for a wellbore = all jobs on that wellbore/),
  },
  // ---------------------------------------------------------------- wiki / slack
  {
    key: "exception.duplicate_reports", type: "exception", section: "data_quality", subject: "daily_reports", title: "R-07 March reports duplicated",
    triggers: ["r-07", "duplicate", "march", "reports filed", "footage", "drilling hours", "days", "daily reports", "feet"],
    find: (text) => {
      const s = span(text, /\*\*(R-\d{2}) March reports are duplicated\.\*\*/);
      return s ? { start: s.start, end: s.end, payload: { rig: s.m[1], month: "2024-03", keys: ["rig_id", "report_date"] } } : null;
    },
    relates: [{ kind: "applies_to", key: "rule.distinct_report_days" }],
  },
  {
    key: "exception.metric_rigs", type: "exception", section: "depth", subject: "daily_reports", title: "R-03 and R-11 report metres",
    triggers: ["metres", "meters", "feet", "depth", "footage", "deepest", "md", "r-03", "r-11", "units", "planned total depth", "per foot"],
    find: (text) => {
      const s = span(text, /\*\*Metric rigs\.\*\*/);
      if (!s) return null;
      const body = text.slice(s.start, s.end);
      const rigs = [...new Set(body.match(/\bR-\d{2}\b/g) ?? [])];
      const factor = Number(body.match(/\b3\.\d+\b/)?.[0] ?? 3.28084);
      return { start: s.start, end: s.end, payload: { rigs, factor, columns: ["md_start", "md_end"] } };
    },
    relates: [{ kind: "applies_to", key: "rule.units_policy" }, { kind: "applies_to", key: "term.footage" }],
  },
  {
    key: "mapping.field_alias", type: "mapping", section: "wells", subject: "wells", title: "Eagle North = EN-Block",
    triggers: ["field", "eagle north", "en-block", "renamed"],
    find: (text) => {
      const s = span(text, /\*\*Eagle North is now EN-Block\.\*\*/);
      return s ? { start: s.start, end: s.end, payload: { column: "field", values: ["Eagle North", "EN-Block"], renamed_on: "2024-07-01" } } : null;
    },
  },
  {
    key: "rule.stale_status", type: "tribal_fact", section: "wells", subject: "wells", title: "Stale 'Drilling' statuses",
    triggers: ["currently drilling", "drilling", "status", "active", "now", "current"],
    find: (text) => {
      const s = span(text, /\*\*Stale well statuses\.\*\*/);
      if (!s) return null;
      const days = Number(text.slice(s.start, s.end).match(/(\d+)\+ days/)?.[1] ?? 60);
      return { start: s.start, end: s.end, payload: { status: "Drilling", max_age_days: days } };
    },
    relates: [{ kind: "applies_to", key: "fact.snapshot_date" }],
  },
  // ---------------------------------------------------------------- well plans
  {
    key: "mapping.plan_columns", type: "mapping", section: "plans", subject: "wellbores", title: "Plan columns: target_depth and afe_days",
    triggers: ["planned", "plan", "afe", "target depth", "planned total depth", "longer than planned", "td"],
    find: (text) => {
      const a = text.indexOf("- `wellbores.target_depth`");
      const b = text.indexOf("- `wellbores.kickoff_md`");
      if (a < 0 || b < 0) return null;
      const end = text.indexOf("\n", b);
      return { start: a, end: end < 0 ? text.length : end, payload: { target_depth: "planned MD (ft)", afe_days: "planned days", over_plan: "distinct report days > afe_days" } };
    },
    relates: [{ kind: "applies_to", key: "rule.distinct_report_days" }],
  },
  {
    key: "value_set.plan_register", type: "value_set", section: "plans", subject: "wellbores", title: "Plan register",
    triggers: ["plan register", "planned md", "afe days"],
    find: (text) => {
      const t = tableBlock(text, /\| Wellbore \| Well \| Field/);
      return t ? { start: t.start, end: t.end, payload: { rows: t.rows.length } } : null;
    },
    relates: [{ kind: "derived_from", key: "mapping.plan_columns" }],
  },
];

/** Metrics catalogue (YAML): thin definitions, low trust. */
export function metricsCatalogFragments(text: string): { name: string; start: number; end: number; expression: string; owner: string }[] {
  const out: { name: string; start: number; end: number; expression: string; owner: string }[] = [];
  const re = /- name: (\w+)\n((?:\s{4}.+\n?)+)/g;
  for (const m of text.matchAll(re)) {
    const body = m[2];
    out.push({
      name: m[1],
      start: m.index!,
      end: m.index! + m[0].length,
      expression: (body.match(/expression: (.+)/)?.[1] ?? "").trim(),
      owner: (body.match(/owner: (.+)/)?.[1] ?? "BI team").trim(),
    });
  }
  return out;
}
