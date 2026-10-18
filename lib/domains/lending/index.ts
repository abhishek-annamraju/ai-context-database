import type { DomainModule } from "..";
import { compileLending } from "./compile";
import { RECOGNIZERS } from "./recognizers";

export const lending: DomainModule = {
  domain: "lending",
  schema: "northstar",
  company: "NorthStar Lending",
  asOf: "2024-09-30",
  recognizers: RECOGNIZERS,
  compile: compileLending,
  sections: [
    ["pull_through", /pull[- ]?through|conversion|lock[- ]to[- ]fund/],
    ["locks", /\blocks?\b|expir|extended|extension/],
    ["margin", /margin|\bbps\b|basis points|revenue|profitab|fee|gain on sale/],
    ["pipeline", /in process|pipeline|underwriting|clear to close|milestone|cycle time|days from application/],
    ["applications", /applications?\b|withdrawn|denied|duplicate|broker/],
    ["amounts", /loan amount|amount|thousands/],
    ["fundings", /funded|funding|investor|portfolio/],
    ["reporting", /business day|each day|per day|\bday\b/],
    ["plans", /plan\b|target|behind|minimum|pace/],
    ["credit", /fico|ltv|dti/],
  ],
  entities: /\b(?:B-\d{2}|LO-\d{3}|A-\d{6})\b/g,
  probes: {
    "metric.loan_margin": "What is the loan margin in bps for branch B-03?",
    "rule.revenue": "What was the total revenue on funded loans?",
    "term.pull_through": "What is the pull-through rate for Broker applications?",
  },
  learnables: [
    { key: "rule.distinct_applications", title: "Count distinct (borrower, application date)", applies: /application/, payloads: [{ keys: ["borrower_ref", "app_date"] }], section: "applications", subject: "applications" },
    { key: "rule.business_day", title: "Business day is Eastern (UTC−5)", applies: /\bday\b|underwriting|clear to close/, payloads: [{ offset_hours: 5 }, { offset_hours: 4 }], section: "reporting", subject: "milestones" },
    { key: "rule.current_lock", title: "Use the latest lock version", applies: /\blocks?\b/, payloads: [{ order: "lock_seq" }], section: "locks", subject: "rate_locks" },
    { key: "rule.null_investor", title: "NULL investor = Portfolio", applies: /investor|portfolio/, payloads: [{ label: "Portfolio" }], section: "fundings", subject: "fundings" },
  ],
  scopePersona: { finance: "finance_analyst", capital_markets: "capital_markets" },
  catalogLinks: { pull_through: ["term.pull_through"], revenue: ["rule.revenue"], loan_margin_bps: ["metric.loan_margin"], active_pipeline: ["rule.stale_pipeline"] },
  ladder: {
    order: ["glossary", "reporting_standard", "lock_manual", "data_guide", "finance_memo", "capmkt_memo"],
    labels: { glossary: "+ Glossary", reporting_standard: "+ Reporting standard", lock_manual: "+ Lock desk manual", data_guide: "+ Data guide", finance_memo: "+ Finance memo", capmkt_memo: "+ Capital Markets memo (conflict)" },
    tail: [{ name: "+ Wiki / Slack", add: ["wiki"] }, { name: "+ Branch plan", add: ["branch_plan"] }],
    resolution: { key: "metric.loan_margin", mode: "branch", default_scope: "finance" },
    dip: { term: "loan margin", first: "Finance memo", second: "Capital Markets memo", resolve: "branching Finance vs Capital Markets" },
  },
  presentTable: "milestones",
  llm: {
    describe: "NorthStar Lending's mortgage origination database",
    payloads: `term.pull_through {denominator: "locks"|"applications"}, rule.business_day {offset_hours: 5}, exception.thousands_branches {branches: [...], factor: 1000}, exception.all_in_investors {investors: [...]}, metric.loan_margin {net: true|false} with scope finance|capital_markets.`,
  },
  ui: {
    examples: [
      "What is the pull-through rate by branch?",
      "How many rate locks expire in the next 7 days?",
      "How many applications are currently in process?",
      "What is the loan margin in bps for branch B-03?",
      "How many applications did each branch take in March 2024?",
      "What is the average loan amount of Retail applications by branch?",
      "How many funded loans went to each investor?",
      "Which branches are behind plan?",
    ],
    unanswerable: ["What was the DTI ratio for application A-000123?", "What is each loan officer's customer satisfaction score?", "How many loans did we service in 2023?"],
    personas: [["branch_manager", "Branch Manager"], ["capital_markets", "Capital Markets Analyst"], ["ops_lead", "Operations Lead"], ["finance_analyst", "Finance Analyst"]],
    placeholder: "Ask a question about NorthStar's loan pipeline",
    hook: "that pull-through counts only locked loans, that an extended rate lock leaves its old rows saying Locked, that two branches record loan amounts in thousands, or that Finance and Capital Markets define loan margin differently",
    tables: "6 tables",
  },
};
