/**
 * The /revenue-gtm-demo seed data in one place: Keyline Identity (fictional) on Wednesday
 * 24 September 2025, the day before its Q3 forecast call. One file per source.
 */
import type { RevenueData, SourceMeta } from "../types";
import * as accounts from "./crm_accounts";
import * as calls from "./call_transcripts";
import * as contracts from "./contracts";
import * as emails from "./email_threads";
import * as finance from "./finance_billing";
import * as forecast from "./forecast_submissions";
import * as glossary from "./glossary";
import * as opps from "./crm_opportunities";
import * as playbook from "./playbook_rules";
import * as slack from "./slack_messages";
import * as usage from "./product_usage";

export const AS_OF = "2025-09-24";
export const COMPANY = "Keyline Identity";

/** The 11 sources, in the order Step 3 shows them. */
export const SOURCES: SourceMeta[] = [
  opps.META, accounts.META, calls.META, emails.META, slack.META, finance.META,
  contracts.META, usage.META, forecast.META, playbook.META, glossary.META,
];

export const DATA: RevenueData = {
  asOf: AS_OF,
  users: accounts.USERS, partners: accounts.PARTNERS, accounts: accounts.ACCOUNTS,
  opportunities: opps.OPPORTUNITIES, rollups: opps.ROLLUPS,
  calls: calls.CALLS, emails: emails.EMAILS, slack: slack.SLACK,
  invoices: finance.INVOICES, bookings: finance.BOOKINGS, approvals: finance.APPROVALS, fx: finance.FX,
  contracts: contracts.CONTRACTS, usage: usage.USAGE, submissions: forecast.SUBMISSIONS,
  playbook: playbook.PLAYBOOK, matrix: playbook.MATRIX, quotas: playbook.QUOTAS, owners: playbook.OWNERS,
  glossary: glossary.GLOSSARY,
};

export { LAST_WEEK, THIS_WEEK } from "./forecast_submissions";
export { WEEKS } from "./product_usage";
