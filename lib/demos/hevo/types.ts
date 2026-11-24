/** Shapes of Kitebase's synthetic files (content/hevo/kitebase). Times are local "YYYY-MM-DD HH:MM" strings. */
export type Region = "IN" | "US";
export type SourceId = "pg" | "mysql" | "stripe" | "sf" | "hs" | "zd" | "ld" | "gads" | "fathom";

export interface Org { org_id: string; name: string; domain: string; country: Region; plan: string; seats: number; created_at: string }
export interface Subscription { org_id: string; plan: string; status: string; mrr: number; billing_day: number; renews_on: string; updated_at: string }
export interface User { user_id: string; org_id: string; email: string; role: string }
export interface Invoice { invoice_id: string; org_id: string; period: string; amount: number; status: string; due_on: string }
export interface StripeCustomer { id: string; email: string; metadata: { org_id: string } }
export interface Charge { id: string; ts: string; kind: "upgrade" | "subscription"; customer?: string; workspace?: string; country: Region; amount: number; status: "succeeded" | "declined"; decline_code: string | null }
export interface SfAccount { Id: string; Name: string; Website: string; BillingCountry: string; OwnerId: string; Segment__c: "enterprise" | "mid"; ARR__c: number; Renewal_Date__c: string }
export interface Opportunity { Id: string; AccountId: string; Name: string; Type: string; StageName: string; Amount: number; CloseDate: string; OwnerId: string }
export interface HubspotSchema { object: string; contacts: number; snapshots: { at: string; properties: string[]; added?: Record<string, { type: string; options: string[]; created_by: string }> }[] }
export interface ZdOrg { id: number; name: string; domain_names: string[] }
export interface Ticket { id: number; created: string; org_id: number; requester: string; subject: string; body: string; category: string; status: string }
export interface Spend { day: string; country: Region; campaign: string; cost: number; clicks: number }
export interface FlagEvent { id: string; ts: string; flag: string; change: "on" | "off"; target: string; by: string; area: string; country?: Region; note?: string }
export interface Call { id: string; ts: string; account: string; org: string; kind: string; speaker: string; lines: string[] }
export interface Connector { id: SourceId; name: string; product: string; mode: string; objects: string[]; eventsPerDay: number }
export interface LogEntry { id: string; ts: string; connector: SourceId; object: string; kind: string; severity: "info" | "warning" | "critical"; detail: string; resolved: string | null; fix: string; events?: number; fullReloadEvents?: number; failedEvents?: number; cause?: string; field?: string }
export interface LineageNode { id: string; kind: "source" | "table" | "model" | "dashboard" | "sync"; name: string; owner?: string }
export interface Lineage { nodes: LineageNode[]; edges: [string, string][]; metrics: { id: string; name: string; from: string; owner: string }[] }
export interface Person { id: string; name: string; role: string; region?: Region }
export interface Company { name: string; about: string; destination: string; dbtModels: string[]; competitors: string[]; costPerMillionEvents: number; costNote: string; asOf: { health: string; answers: string; learn: string }; people: Person[]; contract: { name: string; eventsPerMonth: number; renews: string; overagePerMillion: number; note: string } }
export interface Question { id: string; q: string; decision: string; needs: string[]; tags: string[]; perMonth: number; impact: number; topic: string }
export interface Role { person: string; role: string; level: "CXO" | "Head" | "Mid" | "Junior"; topQuestion: string; decision: string; cadence: string; tooLate: string; questions: Question[] }
export interface Owners { topics: Record<string, string>; topicNames: Record<string, string>; connected: string[]; sourceNames: Record<string, string> }
export interface GlossaryEntry { term: string; team: string; definition: string; source: string }
export interface Delivery { person: string; role: string; channel: string; schedule: "daily" | "weekly" | "realtime"; at?: string; day?: string; needsReady?: string[]; rule?: { kind: string; afterMinutes: number }; update?: string; learned: string }
export interface Golden { id: string; asker: string; question: string; intent: string; params: Record<string, string>; expect: Record<string, string | number | boolean> }

export interface RawData {
  company: Company; connectors: Connector[]; log: LogEntry[]; lineage: Lineage;
  orgs: Org[]; subscriptions: Subscription[]; users: User[]; invoices: Invoice[];
  customers: StripeCustomer[]; charges: Charge[]; sfAccounts: SfAccount[]; opps: Opportunity[];
  hubspot: HubspotSchema; zdOrgs: ZdOrg[]; tickets: Ticket[]; spend: Spend[]; flags: FlagEvent[]; calls: Call[];
  roles: Role[]; owners: Owners; glossary: GlossaryEntry[]; golden: Golden[]; delivery: Delivery[];
}

/** "2026-11-16 08:00" → "Mon 16 Nov, 08:00". String maths only, so server and browser always agree. */
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const dayName = (ts: string) => DOW[(Number(ts.slice(8, 10)) - 2 + 700) % 7];
export const when = (ts: string) => `${dayName(ts)} ${Number(ts.slice(8, 10))} Nov${ts.length > 10 ? `, ${ts.slice(11, 16)}` : ""}`;
/** Minutes since 1 Nov, for differences within the demo's month. */
const mins = (t: string) => Number(t.slice(8, 10)) * 1440 + Number(t.slice(11, 13) || 0) * 60 + Number(t.slice(14, 16) || 0);
export const hoursBetween = (a: string, b: string) => (mins(b) - mins(a)) / 60;
/** Whole days from one "YYYY-MM-DD" to another, across months. */
export const daysBetween = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);
export const money = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${Math.round(n)}`);
export const num = (n: number) => n.toLocaleString("en-US");
