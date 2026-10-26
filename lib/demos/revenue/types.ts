/**
 * Types for the /revenue-gtm-demo seed data: Keyline Identity (fictional) in the week of its Q3
 * forecast call. One type per source; every record carries the dates a citation needs.
 */

export type SourceId =
  | "crm_opportunities" | "crm_accounts" | "call_transcripts" | "email_threads" | "slack_messages"
  | "finance_billing" | "contracts" | "product_usage" | "forecast_submissions" | "playbook_rules" | "glossary";

/** Where a source comes from, who owns it and when it last changed (Step 3). */
export interface SourceMeta { id: SourceId; title: string; system: string; owner: string; updated: string; icon: string }

export type Currency = "USD" | "EUR" | "INR";
export type Stage = "Discovery" | "Evaluation" | "Proposal" | "Negotiation" | "Commit" | "Closed won" | "Closed lost";
export type DealType = "New business" | "Expansion" | "Renewal";
export type Health = "green" | "yellow" | "red";

// ------------------------------------------------------------------ CRM
export interface User { id: string; name: string; title: string; team: string; territory: string | null; managerId: string | null }
export interface Partner { id: string; name: string; kind: string }
export interface Account {
  id: string; name: string; region: "NA" | "EMEA" | "APAC"; currency: Currency; industry: string;
  parentId: string | null; ownerId: string; csOwnerId: string | null;
  customer: boolean; csHealth: Health | null; csHealthUpdated: string | null; renewalDate: string | null;
}
export interface Meddpicc {
  metrics: string; economicBuyer: string; decisionCriteria: string; decisionProcess: string;
  paperProcess: string; identifyPain: string; champion: string; competition: string;
}
export interface Quote { version: number; listPrice: number; discountPct: number; date: string }
export interface FieldChange { date: string; field: string; from: string; to: string }
export interface Opportunity {
  id: string; name: string; accountId: string; ownerId: string; partnerId: string | null;
  type: DealType; stage: Stage;
  /** As entered by the rep, in the deal currency: subscription plus services and one-time fees. */
  amount: number; currency: Currency; services: number; oneTime: number;
  closeDate: string; createdDate: string;
  nextStep: string; nextStepUpdated: string; lastUpdated: string;
  meddpicc: Meddpicc; quote: Quote | null; history: FieldChange[];
}
/** A saved CRM report: it adds up `amount` across the listed deals. */
export interface Rollup { id: string; name: string; asOf: string; currency: "USD"; oppIds: string[]; total: number }

// ------------------------------------------------------------------ conversations
export interface Participant { name: string; org: string; title: string }
export interface CallLine { t: string; speaker: string; text: string }
export interface Call { id: string; accountId: string; oppId: string | null; date: string; title: string; participants: Participant[]; lines: CallLine[] }
export interface EmailMessage { id: string; from: string; to: string; date: string; body: string }
export interface EmailThread { id: string; accountId: string | null; oppId: string | null; subject: string; messages: EmailMessage[] }
export interface SlackMessage { id: string; channel: "#deals" | "#forecast" | "#cs-escalations"; author: string; date: string; text: string }

// ------------------------------------------------------------------ finance
export interface Invoice { id: string; accountId: string; date: string; amount: number; currency: Currency; status: "paid" | "open" | "overdue"; description: string }
export interface Booking { oppId: string; accountId: string; closeDate: string; currency: Currency; subscription: number; services: number; oneTime: number }
export interface Approval { id: string; oppId: string; approvedPct: number; approver: string; approverRole: string; date: string; note: string }
/** `1 base = rate quote`, valid from `asOf`. */
export interface FxRate { id: string; base: Currency; quote: Currency; rate: number; asOf: string }

// ------------------------------------------------------------------ contracts and usage
export interface RampYear { year: number; from: string; to: string; amount: number }
export interface Contract {
  id: string; accountId: string; oppId: string | null; title: string; currency: Currency;
  start: string; termMonths: number; annualValue: number; ramp: RampYear[] | null;
  renewalDate: string; status: "signed" | "unsigned"; signedDate: string | null; covers: string[]; note: string;
}
export interface UsageWeek { accountId: string; week: string; wau: number; sso: number; mfa: number; accessReviews: number }

// ------------------------------------------------------------------ forecast, playbook, glossary
export interface Submission {
  id: string; week: string; submitterId: string; role: "rep" | "manager"; forRepId: string;
  commit: number; bestCase: number; pipeline: number; note: string;
}
export interface PlaybookRule { id: string; title: string; text: string; owner: string; updated: string }
export interface MatrixRow { id: string; upToPct: number; approverRole: string; approver: string }
export interface Quota { id: string; period: string; scope: string; amount: number | null; note: string }
export interface DataOwner { id: string; topic: string; owner: string; team: string }
export interface Definition { id: string; text: string; owner: string; team: string; status: "approved" | "proposed" | "in use" | "retired" }
export interface GlossaryEntry { term: string; key: "arr" | "bookings" | "tcv" | "commit" | "churn"; status: "approved" | "conflict"; updated: string; definitions: Definition[] }

export interface RevenueData {
  asOf: string;
  users: User[]; partners: Partner[]; accounts: Account[];
  opportunities: Opportunity[]; rollups: Rollup[];
  calls: Call[]; emails: EmailThread[]; slack: SlackMessage[];
  invoices: Invoice[]; bookings: Booking[]; approvals: Approval[]; fx: FxRate[];
  contracts: Contract[]; usage: UsageWeek[]; submissions: Submission[];
  playbook: PlaybookRule[]; matrix: MatrixRow[]; quotas: Quota[]; owners: DataOwner[];
  glossary: GlossaryEntry[];
}
