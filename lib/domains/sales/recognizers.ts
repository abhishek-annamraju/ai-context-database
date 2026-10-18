/**
 * Offline extraction library for the B2B sales domain (Keyline). Same contract as the
 * drilling recognizers: a recognizer fires only if its statement appears in a loaded
 * document, and parses its payload from the matched span.
 */
import { simple, span, tableBlock, type Hit, type Recognizer } from "../../engine/recognizers";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const between = (text: string, startRe: RegExp, payload: (s: string) => Record<string, unknown>): Hit | null => {
  const s = span(text, startRe);
  return s ? { start: s.start, end: s.end, payload: payload(text.slice(s.start, s.end)) } : null;
};

/** Rep ids in a span, expanding "SR-129 to SR-132". */
function repIds(s: string): string[] {
  const range = s.match(/SR-(\d{3}) to SR-(\d{3})/);
  if (range) return Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, i) => `SR-${Number(range[1]) + i}`);
  return [...new Set(s.match(/SR-\d{3}/g) ?? [])];
}

export const RECOGNIZERS: Recognizer[] = [
  // ---------------------------------------------------------------- glossary
  {
    key: "term.deal", type: "definition", section: "deals", subject: "deals", title: "Deal amount is ARR as entered",
    triggers: ["deal", "deals", "amount", "deal amount", "arr"],
    find: simple(/\*\*Deal\*\*: one sales opportunity/, () => ({ amount: "ARR" })),
  },
  {
    key: "term.won", type: "definition", section: "bookings", subject: "deals", title: "Won = stage Closed Won",
    triggers: ["won", "closed won", "win", "wins"],
    find: simple(/\*\*Won deal\*\*: a deal whose `stage` is `Closed Won`/, () => ({ stage: "Closed Won" })),
  },
  {
    key: "term.win_rate", type: "definition", section: "win_rate", subject: "deals", title: "Win rate = won ÷ closed",
    triggers: ["win rate", "win", "conversion"],
    find: simple(/\*\*Win rate\*\*: won deals ÷ \*\*closed\*\* deals/, () => ({ denominator: "closed" })),
    relates: [{ kind: "derived_from", key: "term.won" }],
  },
  {
    key: "term.sales_cycle", type: "definition", section: "deals", subject: "deals", title: "Sales cycle = created to close",
    triggers: ["sales cycle", "cycle", "days to close"],
    find: simple(/\*\*Sales cycle\*\*: days from `created_date` to `close_date`/, () => ({ from: "created_date", to: "close_date" })),
  },
  {
    key: "term.services", type: "definition", section: "bookings", subject: "deals", title: "Services are one-time work",
    triggers: ["services", "implementation"],
    find: simple(/\*\*Services\*\*: one-time implementation work/),
    relates: [{ kind: "applies_to", key: "metric.bookings" }],
  },
  {
    key: "term.source", type: "definition", section: "attribution", subject: "deals", title: "Source = where the deal came from",
    triggers: ["source", "sources", "attribution", "sourced"],
    find: simple(/\*\*Source\*\*: where the deal came from/),
    relates: [{ kind: "applies_to", key: "rule.null_source" }],
  },
  {
    key: "term.nps", type: "definition", section: "accounts", subject: "accounts", title: "NPS is not stored",
    triggers: ["nps", "net promoter", "promoter score"],
    find: simple(/\*\*NPS\*\*[^\n]*not stored/i, () => ({ stored: false })),
  },
  // ---------------------------------------------------------------- reporting standard
  {
    key: "rule.fiscal_calendar", type: "rule", section: "reporting", subject: "deals", title: "Fiscal year starts 1 February",
    triggers: ["q1", "q2", "q3", "q4", "quarter", "fiscal", "fiscal quarter", "fy2025"],
    informalType: "tribal_fact",
    find: (text) => {
      const s = span(text, /fiscal year starts (?:on )?1 (January|February|March|April|May|June|July|August|September|October|November|December)/i);
      return s ? { start: s.start, end: s.end, payload: { start_month: MONTHS.indexOf(s.m[1].toLowerCase()) + 1, fiscal_year: 2025 } } : null;
    },
  },
  {
    key: "rule.fiscal_quarters", type: "rule", section: "reporting", subject: "deals", title: "Quarters are fiscal quarters",
    triggers: ["q1", "q2", "q3", "q4", "quarter"],
    find: simple(/\*\*Quarters in all sales reporting are fiscal quarters\*\*/, () => ({ fiscal: true })),
    relates: [{ kind: "derived_from", key: "rule.fiscal_calendar" }],
  },
  {
    key: "rule.distinct_deals", type: "rule", section: "deals", subject: "deals", title: "Count distinct (account, rep, created date)",
    triggers: ["deals", "deal", "how many deals", "created", "won", "lost", "deal amount", "win rate", "bookings", "booked", "arr", "quota"],
    find: simple(/Count \*\*distinct \(account_id, rep_id, created_date\)\*\*/, () => ({ keys: ["account_id", "rep_id", "created_date"] })),
  },
  {
    key: "fact.snapshot_date", type: "definition", section: "reporting", subject: "all", title: "Data snapshot date",
    triggers: ["currently", "current", "now", "open", "as of", "snapshot"],
    find: (text) => {
      const s = span(text, /as of the \*\*(\d{4}-\d{2}-\d{2})\*\* data snapshot/);
      return s ? { start: s.start, end: s.end, payload: { as_of: s.m[1] } } : null;
    },
  },
  {
    key: "rule.units_policy", type: "rule", section: "amounts", subject: "deals", title: "Amounts are reported in dollars",
    triggers: ["amount", "deal amount", "dollars"],
    find: simple(/All amounts are reported in \*\*US dollars\*\*/),
    relates: [{ kind: "applies_to", key: "exception.thousands_reps" }],
  },
  // ---------------------------------------------------------------- quote guide
  {
    key: "rule.quote_versions", type: "rule", section: "quotes", subject: "quotes", title: "Every quote change is a new version row",
    triggers: ["quote", "quotes", "version"],
    find: simple(/Every change to a quote is written as a \*\*new version row\*\*/),
    relates: [{ kind: "applies_to", key: "rule.current_quote" }],
  },
  {
    key: "rule.current_quote", type: "rule", section: "quotes", subject: "quotes", title: "Current quote = highest quote_version",
    triggers: ["quote", "quotes", "current quotes", "signed", "awaiting signature", "discount", "net price"],
    find: simple(/The \*\*current quote\*\* is the row with the \*\*highest `quote_version`\*\*/, () => ({ order: "quote_version" })),
    relates: [{ kind: "derived_from", key: "rule.quote_versions" }],
  },
  {
    key: "term.quote_status", type: "value_set", section: "quotes", subject: "quotes", title: "Quote statuses",
    triggers: ["awaiting signature", "signature", "signed", "sent", "declined"],
    find: simple(/`Sent`: waiting for the customer's signature/, () => ({ awaiting: "Sent", signed: "Signed", declined: "Declined" })),
    relates: [{ kind: "derived_from", key: "rule.current_quote" }],
  },
  // ---------------------------------------------------------------- data guide
  {
    key: "exception.thousands_reps", type: "exception", section: "amounts", subject: "deals", title: "APAC reps' amounts are in thousands",
    triggers: ["amount", "deal amount", "average deal amount", "thousands", "apac", "pipeline", "bookings", "booked", "arr", "quota", "coverage", "sr-129", "sr-130", "sr-131", "sr-132"],
    informalType: "tribal_fact",
    find: (text) => {
      const s = span(text, /SR-\d{3}[^\n]*?(?:by \*\*1000\*\*|×\s*1000)/);
      return s ? { start: s.start, end: s.end, payload: { reps: repIds(text.slice(s.start, s.end)), factor: 1000 } } : null;
    },
  },
  {
    key: "rule.null_source", type: "rule", section: "attribution", subject: "deals", title: "NULL source = Unattributed",
    triggers: ["source", "unattributed", "attribution", "each source", "by source"],
    informalType: "tribal_fact",
    find: (text) => between(text, /NULL `deals\.source` means[^\n]*|null = unattributed/i, () => ({ label: "Unattributed" })),
  },
  // ---------------------------------------------------------------- finance memo
  {
    key: "rule.bookings_won", type: "rule", section: "bookings", subject: "deals", title: "Bookings = won deals on their close date",
    triggers: ["bookings", "booked", "arr"],
    find: simple(/\*\*Bookings\*\* are won deals, counted on their close date/, () => ({ stage: "Closed Won", date: "close_date" })),
    relates: [{ kind: "derived_from", key: "term.won" }],
  },
  {
    key: "exception.bundled_team", type: "exception", section: "bookings", subject: "deals", title: "Strategic team amounts already include services",
    triggers: ["bookings", "booked", "arr", "services", "strategic", "quota"],
    find: (text) => between(text, /for deals sold by the \*\*(\w+)\*\* team, `amount_usd` already \*includes\* services/, (s) => ({ teams: [s.match(/the \*\*(\w+)\*\* team/)![1]] })),
  },
  {
    key: "metric.bookings", type: "definition", section: "bookings", subject: "deals", title: "Bookings",
    triggers: ["bookings", "booked", "arr", "quota", "attainment"],
    find: (text) => {
      const s = span(text, /\*\*Bookings (includes|excludes) services/);
      if (!s) return null;
      const include = s.m[1] === "includes";
      return { start: s.start, end: s.end, payload: { services: include ? "include" : "exclude" }, scope: include ? "sales" : "finance" };
    },
    relates: [{ kind: "derived_from", key: "rule.bookings_won" }, { kind: "applies_to", key: "exception.bundled_team" }],
  },
  // ---------------------------------------------------------------- wiki
  {
    key: "exception.duplicate_deals", type: "exception", section: "deals", subject: "deals", title: "February EMEA deals duplicated",
    triggers: ["deals", "february", "emea", "duplicate", "created"],
    find: (text) => between(text, /\*\*February EMEA deals are duplicated\.\*\*/, () => ({ region: "EMEA", month: "2024-02", keys: ["account_id", "rep_id", "created_date"] })),
    relates: [{ kind: "applies_to", key: "rule.distinct_deals" }],
  },
  {
    key: "mapping.segment_alias", type: "mapping", section: "deals", subject: "deals", title: "SMB = SMB Velocity",
    triggers: ["smb", "segment", "segments", "by segment"],
    find: (text) => between(text, /\*\*SMB is now SMB Velocity\.\*\*/, () => ({ column: "segment", values: ["SMB", "SMB Velocity"], current: "SMB Velocity", renamed_on: "2024-05-01" })),
  },
  {
    key: "rule.stale_pipeline", type: "tribal_fact", section: "pipeline", subject: "deals", title: "Stale open deals",
    triggers: ["open", "pipeline", "open pipeline", "currently", "coverage"],
    find: (text) => between(text, /\*\*Stale pipeline\.\*\*/, (s) => ({ stages: ["Discovery", "Evaluation", "Proposal", "Negotiation"], max_age_days: Number(s.match(/(\d+)\+ days/)?.[1] ?? 90) })),
    relates: [{ kind: "applies_to", key: "fact.snapshot_date" }],
  },
  // ---------------------------------------------------------------- quota plan
  {
    key: "mapping.quota_columns", type: "mapping", section: "plans", subject: "reps", title: "annual_quota_usd is annual; quarterly = /4",
    triggers: ["quota", "hit quota", "attainment", "quarterly quota", "coverage"],
    find: (text) => {
      const s = span(text, /`reps\.annual_quota_usd` is each rep's \*\*annual\*\*/);
      if (!s) return null;
      const per = text.match(/`annual_quota_usd \/ (\d+)`/);
      const end = per ? text.indexOf("\n", per.index!) : s.end;
      return { start: s.start, end: end < 0 ? text.length : end, payload: { annual: true, per: Number(per?.[1] ?? 4), definition: "finance" } };
    },
  },
  {
    key: "rule.pipeline_coverage", type: "rule", section: "plans", subject: "reps", title: "Required pipeline coverage",
    triggers: ["coverage", "pipeline coverage", "required pipeline"],
    find: simple(/open pipeline of at least \*\*([\d.]+)x their quarterly quota\*\*/, (m) => ({ multiple: Number(m[1]) })),
    relates: [{ kind: "applies_to", key: "rule.stale_pipeline" }],
  },
  {
    key: "value_set.quota_register", type: "value_set", section: "plans", subject: "reps", title: "Quota register",
    triggers: ["quota register", "annual quota"],
    find: (text) => {
      const t = tableBlock(text, /\| Rep \| Name \| Team/);
      return t ? { start: t.start, end: t.end, payload: { rows: t.rows.length } } : null;
    },
    relates: [{ kind: "derived_from", key: "mapping.quota_columns" }],
  },
];
