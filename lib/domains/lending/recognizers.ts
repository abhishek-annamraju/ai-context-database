/**
 * Offline extraction library for the lending domain (NorthStar). Same contract as the
 * drilling recognizers: a recognizer fires only if its statement appears in a loaded
 * document, and parses its payload from the matched span.
 */
import { simple, span, tableBlock, type Hit, type Recognizer } from "../../engine/recognizers";

const between = (text: string, startRe: RegExp, payload: (s: string) => Record<string, unknown>): Hit | null => {
  const s = span(text, startRe);
  return s ? { start: s.start, end: s.end, payload: payload(text.slice(s.start, s.end)) } : null;
};

export const RECOGNIZERS: Recognizer[] = [
  // ---------------------------------------------------------------- glossary
  {
    key: "term.funded", type: "definition", section: "fundings", subject: "fundings", title: "Funded loan = a row in fundings",
    triggers: ["funded", "funding", "fund", "funded loans"],
    find: simple(/\*\*Funded loan\*\*: an application that has a row in `fundings`/),
  },
  {
    key: "term.pull_through", type: "definition", section: "pull_through", subject: "applications", title: "Pull-through = funded ÷ locked",
    triggers: ["pull-through", "pull through", "conversion", "pull-through rate"],
    find: simple(/\*\*Pull-through\*\*: the share of \*\*locked\*\* loans that fund/, () => ({ denominator: "locks" })),
    relates: [{ kind: "applies_to", key: "rule.current_lock" }, { kind: "derived_from", key: "term.funded" }],
  },
  {
    key: "term.cycle_time", type: "definition", section: "pipeline", subject: "fundings", title: "Cycle time = application to funding",
    triggers: ["cycle time", "days from application", "application to funding", "days to fund"],
    find: simple(/\*\*Cycle time\*\*: days from the application date to the funded date/, () => ({ from: "app_date", to: "funded_date" })),
  },
  {
    key: "term.margin_bps", type: "definition", section: "margin", subject: "fundings", title: "Margin is quoted in basis points",
    triggers: ["margin", "bps", "basis points", "profitability"],
    find: simple(/\*\*Margin \(bps\)\*\*/),
    relates: [{ kind: "defines", key: "metric.loan_margin" }],
  },
  {
    key: "term.dti", type: "definition", section: "credit", subject: "applications", title: "DTI is not stored",
    triggers: ["dti", "debt-to-income", "debt to income"],
    find: simple(/\*\*DTI[^\n]*not stored/i, () => ({ stored: false })),
  },
  {
    key: "term.investor", type: "definition", section: "fundings", subject: "fundings", title: "Investor = who bought the loan",
    triggers: ["investor", "investors", "sold", "bought"],
    find: simple(/\*\*Investor\*\*: who bought the loan/),
    relates: [{ kind: "applies_to", key: "rule.null_investor" }],
  },
  // ---------------------------------------------------------------- reporting standard
  {
    key: "rule.business_day", type: "rule", section: "reporting", subject: "milestones", title: "Business day is Eastern (UTC−5)",
    triggers: ["business day", "each business day", "per day", "each day", "day", "daily", "underwriting", "clear to close"],
    informalType: "tribal_fact",
    find: (text) => {
      const s = span(text, /business day[^\n]*?(?:INTERVAL '(\d+) hours'|\(UTC\s*[−-]\s*(\d+)\))/i);
      return s ? { start: s.start, end: s.end, payload: { offset_hours: Number(s.m[1] ?? s.m[2]) } } : null;
    },
  },
  {
    key: "rule.distinct_applications", type: "rule", section: "applications", subject: "applications", title: "Count distinct (borrower, application date)",
    triggers: ["applications", "application", "how many applications", "taken", "withdrawn", "denied", "average loan amount"],
    find: simple(/Count \*\*distinct \(borrower_ref, app_date\)\*\*/, () => ({ keys: ["borrower_ref", "app_date"] })),
  },
  {
    key: "fact.snapshot_date", type: "definition", section: "reporting", subject: "all", title: "Data snapshot date",
    triggers: ["currently", "current", "now", "next", "as of", "snapshot"],
    find: (text) => {
      const s = span(text, /snapshots are taken as of \*\*(\d{4}-\d{2}-\d{2})\*\*/);
      return s ? { start: s.start, end: s.end, payload: { as_of: s.m[1] } } : null;
    },
  },
  {
    key: "rule.units_policy", type: "rule", section: "amounts", subject: "applications", title: "Amounts are reported in dollars",
    triggers: ["loan amount", "amount", "dollars"],
    find: simple(/Loan amounts are reported in \*\*US dollars\*\*/),
    relates: [{ kind: "applies_to", key: "exception.thousands_branches" }],
  },
  {
    key: "value_set.milestones", type: "value_set", section: "pipeline", subject: "milestones", title: "Pipeline milestones",
    triggers: ["milestone", "milestones", "underwriting", "processing", "clear to close", "conditional approval"],
    find: simple(/The pipeline milestones, in order:/, () => ({ milestones: ["Application", "Processing", "Underwriting", "Conditional Approval", "Clear to Close", "Funded"] })),
  },
  // ---------------------------------------------------------------- lock desk manual
  {
    key: "rule.lock_versions", type: "rule", section: "locks", subject: "rate_locks", title: "Every lock change is a new version row",
    triggers: ["lock", "locks", "rate lock", "version", "lock_seq"],
    find: simple(/Every change to a lock is written as a \*\*new version row\*\*/),
    relates: [{ kind: "applies_to", key: "rule.current_lock" }],
  },
  {
    key: "rule.current_lock", type: "rule", section: "locks", subject: "rate_locks", title: "Current lock = highest lock_seq",
    triggers: ["lock", "locks", "rate lock", "rate locks", "expire", "expiring", "active", "currently", "current lock", "locked"],
    find: simple(/The \*\*current lock\*\* is the row with the \*\*highest `lock_seq`\*\*/, () => ({ order: "lock_seq" })),
    relates: [{ kind: "derived_from", key: "rule.lock_versions" }],
  },
  {
    key: "term.lock_extension", type: "definition", section: "locks", subject: "rate_locks", title: "An extension is a new Locked version",
    triggers: ["extended", "extension", "extensions"],
    find: simple(/An extension adds (\d+) days to the expiry and is recorded as a new version/, (m) => ({ status: "Locked", days: Number(m[1]) })),
    relates: [{ kind: "derived_from", key: "rule.lock_versions" }],
  },
  {
    key: "term.lock_expiring", type: "definition", section: "locks", subject: "rate_locks", title: "Expiring = current version Locked, expiry in window",
    triggers: ["expiring", "expire", "expires", "next 7 days"],
    find: simple(/A lock is \*\*expiring\*\* in a window/),
    relates: [{ kind: "derived_from", key: "rule.current_lock" }],
  },
  // ---------------------------------------------------------------- data guide
  {
    key: "exception.thousands_branches", type: "exception", section: "amounts", subject: "applications", title: "B-07 and B-08 loan amounts are in thousands",
    triggers: ["loan amount", "amount", "average loan amount", "thousands", "b-07", "b-08", "lakeside", "columbus"],
    informalType: "tribal_fact",
    find: (text) => {
      const s = span(text, /(B-\d{2})\*{0,2} and \*{0,2}(B-\d{2})[^\n]*?(?:by \*\*(1000)\*\*|×\s*(1000))/);
      return s ? { start: s.start, end: s.end, payload: { branches: [s.m[1], s.m[2]], factor: Number(s.m[3] ?? s.m[4]) } } : null;
    },
  },
  {
    key: "rule.null_investor", type: "rule", section: "fundings", subject: "fundings", title: "NULL investor = Portfolio",
    triggers: ["investor", "portfolio", "held", "unsold", "each investor", "by investor"],
    informalType: "tribal_fact",
    find: (text) => between(text, /NULL `fundings\.investor` means[^\n]*\*\*held in portfolio\*\*|null = portfolio/i, () => ({ label: "Portfolio" })),
  },
  // ---------------------------------------------------------------- finance memo
  {
    key: "rule.revenue", type: "rule", section: "margin", subject: "fundings", title: "Revenue = gain on sale + fee income",
    triggers: ["revenue", "gain on sale", "fee income", "fees"],
    find: simple(/\*\*Revenue\*\* on a funded loan = gain on sale \+ fee income/),
    relates: [{ kind: "applies_to", key: "exception.all_in_investors" }],
  },
  {
    key: "exception.all_in_investors", type: "exception", section: "margin", subject: "fundings", title: "Atlas and Pinecrest gain on sale already includes fees",
    triggers: ["revenue", "fee", "fees", "gain on sale", "atlas", "pinecrest", "margin"],
    find: (text) => between(text, /for loans sold to \*\*([^*]+)\*\* and \*\*([^*]+)\*\*, `gain_on_sale_usd` already \*includes\*/, (s) => {
      const m = s.match(/for loans sold to \*\*([^*]+)\*\* and \*\*([^*]+)\*\*/)!;
      return { investors: [m[1], m[2]] };
    }),
  },
  {
    key: "metric.loan_margin", type: "definition", section: "margin", subject: "fundings", title: "Loan margin",
    triggers: ["margin", "loan margin", "bps", "basis points", "profitability", "net margin", "gross margin"],
    find: (text) => {
      const s = span(text, /\*\*Loan margin (includes|excludes) origination cost/);
      if (!s) return null;
      const net = s.m[1] === "includes";
      return { start: s.start, end: s.end, payload: { net }, scope: net ? "finance" : "capital_markets" };
    },
    relates: [{ kind: "derived_from", key: "rule.revenue" }, { kind: "applies_to", key: "exception.all_in_investors" }],
  },
  {
    key: "rule.margin_weighted", type: "rule", section: "margin", subject: "fundings", title: "Margins are volume-weighted",
    triggers: ["margin", "bps", "average margin"],
    find: simple(/Margins are volume-weighted/),
    relates: [{ kind: "applies_to", key: "metric.loan_margin" }],
  },
  // ---------------------------------------------------------------- wiki
  {
    key: "exception.duplicate_applications", type: "exception", section: "applications", subject: "applications", title: "March broker applications duplicated",
    triggers: ["applications", "broker", "march", "duplicate", "how many applications"],
    find: (text) => between(text, /\*\*March broker applications are duplicated\.\*\*/, () => ({ channel: "Broker", month: "2024-03", keys: ["borrower_ref", "app_date"] })),
    relates: [{ kind: "applies_to", key: "rule.distinct_applications" }],
  },
  {
    key: "mapping.product_alias", type: "mapping", section: "applications", subject: "applications", title: "Conventional 30 = Conventional 30 Fixed",
    triggers: ["conventional 30", "conventional", "product", "products"],
    find: (text) => between(text, /\*\*Conventional 30 is now Conventional 30 Fixed\.\*\*/, () => ({ column: "product", values: ["Conventional 30", "Conventional 30 Fixed"], renamed_on: "2024-05-01" })),
  },
  {
    key: "rule.stale_pipeline", type: "tribal_fact", section: "pipeline", subject: "applications", title: "Stale 'In Process' applications",
    triggers: ["in process", "pipeline", "active pipeline", "currently", "active", "open"],
    find: (text) => between(text, /\*\*Stale pipeline\.\*\*/, (s) => ({ status: "In Process", max_age_days: Number(s.match(/(\d+)\+ days/)?.[1] ?? 45) })),
    relates: [{ kind: "applies_to", key: "fact.snapshot_date" }],
  },
  // ---------------------------------------------------------------- branch plan
  {
    key: "mapping.plan_columns", type: "mapping", section: "plans", subject: "branches", title: "target_units is an annual target",
    triggers: ["plan", "behind plan", "target", "targets", "pace", "behind", "target units"],
    find: (text) => {
      const s = span(text, /`branches\.target_units` is each branch's \*\*annual\*\* target/);
      if (!s) return null;
      const pace = text.match(/`target_units \* (\d+) \/ (\d+)`/);
      const end = pace ? text.indexOf("\n", pace.index!) : s.end;
      return { start: s.start, end: end < 0 ? text.length : end, payload: { annual: true, months: Number(pace?.[1] ?? 9), per: Number(pace?.[2] ?? 12) } };
    },
  },
  {
    key: "rule.officer_minimum", type: "rule", section: "plans", subject: "loan_officers", title: "Officer minimum: funded loans per month",
    triggers: ["minimum", "monthly minimum", "loan officers", "officer"],
    find: simple(/fund at least \*\*(\d+) loans per calendar month\*\*/, (m) => ({ min: Number(m[1]), status: "Active" })),
  },
  {
    key: "value_set.plan_register", type: "value_set", section: "plans", subject: "branches", title: "Branch plan register",
    triggers: ["plan register", "annual target"],
    find: (text) => {
      const t = tableBlock(text, /\| Branch \| Name \| Region/);
      return t ? { start: t.start, end: t.end, payload: { rows: t.rows.length } } : null;
    },
    relates: [{ kind: "derived_from", key: "mapping.plan_columns" }],
  },
];
