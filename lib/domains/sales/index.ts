import type { DomainModule } from "..";
import { compileSales } from "./compile";
import { RECOGNIZERS } from "./recognizers";

export const sales: DomainModule = {
  domain: "sales",
  schema: "keyline",
  company: "Keyline Identity",
  asOf: "2024-09-30",
  recognizers: RECOGNIZERS,
  compile: compileSales,
  sections: [
    ["bookings", /booking|booked|\barr\b|services|quota|attainment/],
    ["win_rate", /win rate|\bwon\b|\blost\b/],
    ["pipeline", /\bopen\b|pipeline|coverage|stale/],
    ["quotes", /\bquotes?\b|discount|signature|net price/],
    ["deals", /\bdeals?\b|created|duplicate|sales cycle/],
    ["amounts", /amount|thousands/],
    ["attribution", /source|attribut|marketing/],
    ["reporting", /\bq[1-4]\b|quarter|fiscal/],
    ["plans", /quota|coverage|attainment/],
    ["accounts", /account|industry|region/],
  ],
  entities: /\b(?:SR-\d{3}|D-\d{5}|ACC-\d{4}|Q-\d{5})\b/g,
  probes: {
    "metric.bookings": "What were bookings by team in August 2024?",
    "term.win_rate": "What is the win rate for New Logo deals?",
  },
  learnables: [
    { key: "rule.distinct_deals", title: "Count distinct (account, rep, created date)", applies: /\bdeals?\b|win rate|booking/, payloads: [{ keys: ["account_id", "rep_id", "created_date"] }], section: "deals", subject: "deals" },
    { key: "rule.fiscal_calendar", title: "Fiscal year starts 1 February", applies: /\bq[1-4]\b|quarter/, payloads: [{ start_month: 2, fiscal_year: 2025 }], section: "reporting", subject: "deals" },
    { key: "rule.current_quote", title: "Use the latest quote version", applies: /\bquotes?\b/, payloads: [{ order: "quote_version" }], section: "quotes", subject: "quotes" },
    { key: "rule.null_source", title: "NULL source = Unattributed", applies: /source|unattributed/, payloads: [{ label: "Unattributed" }], section: "attribution", subject: "deals" },
  ],
  scopePersona: { finance: "finance_analyst", sales: "sales_leader" },
  catalogLinks: { win_rate: ["term.win_rate"], bookings: ["metric.bookings"], open_pipeline: ["rule.stale_pipeline"] },
  ladder: {
    order: ["glossary", "reporting_standard", "quote_guide", "data_guide", "finance_memo", "sales_memo"],
    labels: { glossary: "+ Glossary", reporting_standard: "+ Reporting standard", quote_guide: "+ CPQ quote guide", data_guide: "+ CRM data guide", finance_memo: "+ Finance memo", sales_memo: "+ Sales comp memo (conflict)" },
    tail: [{ name: "+ Wiki / Slack", add: ["wiki"] }, { name: "+ Quota plan", add: ["quota_plan"] }],
    resolution: { key: "metric.bookings", mode: "branch", default_scope: "finance" },
    dip: { term: "bookings", first: "Finance memo", second: "Sales comp memo", resolve: "branching Finance vs Sales" },
  },
  presentTable: "stage_history",
  llm: {
    describe: "Keyline Identity's B2B sales CRM and CPQ database",
    payloads: `rule.fiscal_calendar {start_month: 2, fiscal_year: 2025}, exception.thousands_reps {reps: [...], factor: 1000}, exception.bundled_team {teams: ["Strategic"]}, term.win_rate {denominator: "closed"|"all"}, metric.bookings {services: "exclude"|"include"} with scope finance|sales.`,
  },
  ui: {
    examples: [
      "What were bookings by rep in Q2?",
      "What is the win rate by team?",
      "How many deals are currently open?",
      "How many quotes are awaiting signature?",
      "How many deals were created in February 2024?",
      "What is the average deal amount of New Logo deals by team?",
      "How many deals came from each source?",
      "Which reps hit their quota in Q2?",
    ],
    unanswerable: ["What is our net promoter score by account?", "What was the churn rate in 2023?", "How much commission did each rep earn?"],
    personas: [["sales_leader", "Sales Leader"], ["revops", "RevOps Analyst"], ["marketing", "Marketing Ops"], ["finance_analyst", "Finance Analyst"]],
    placeholder: "Ask a question about Keyline's sales pipeline",
    hook: "that Q2 means May to July because the fiscal year starts in February, that win rate counts only closed deals, that APAC amounts are in thousands, or that Finance and Sales define bookings differently",
    tables: "5 tables",
  },
};
