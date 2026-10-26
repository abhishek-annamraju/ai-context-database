/**
 * Validation schemas for the seed data. The page checks the data against them when it is built,
 * and the tests check them too, so a typo in a seed file fails loudly instead of skewing a number.
 */
import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date like 2025-09-24");
const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "a time like 2025-09-24T09:05");
const currency = z.enum(["USD", "EUR", "INR"]);
const money = z.number().nonnegative();

export const User = z.object({ id: z.string(), name: z.string(), title: z.string(), team: z.string(), territory: z.string().nullable(), managerId: z.string().nullable() });
export const Partner = z.object({ id: z.string(), name: z.string(), kind: z.string() });
export const Account = z.object({
  id: z.string(), name: z.string(), region: z.enum(["NA", "EMEA", "APAC"]), currency, industry: z.string(),
  parentId: z.string().nullable(), ownerId: z.string(), csOwnerId: z.string().nullable(),
  customer: z.boolean(), csHealth: z.enum(["green", "yellow", "red"]).nullable(), csHealthUpdated: date.nullable(), renewalDate: date.nullable(),
});
const Meddpicc = z.object({
  metrics: z.string(), economicBuyer: z.string(), decisionCriteria: z.string(), decisionProcess: z.string(),
  paperProcess: z.string(), identifyPain: z.string(), champion: z.string(), competition: z.string(),
});
export const Opportunity = z.object({
  id: z.string().regex(/^OPP-\d{3}$/), name: z.string(), accountId: z.string(), ownerId: z.string(), partnerId: z.string().nullable(),
  type: z.enum(["New business", "Expansion", "Renewal"]),
  stage: z.enum(["Discovery", "Evaluation", "Proposal", "Negotiation", "Commit", "Closed won", "Closed lost"]),
  amount: money, currency, services: money, oneTime: money,
  closeDate: date, createdDate: date, nextStep: z.string(), nextStepUpdated: date, lastUpdated: date,
  meddpicc: Meddpicc,
  quote: z.object({ version: z.number().int().positive(), listPrice: money, discountPct: z.number().min(0).max(100), date }).nullable(),
  history: z.array(z.object({ date, field: z.string(), from: z.string(), to: z.string() })),
});
export const Rollup = z.object({ id: z.string(), name: z.string(), asOf: date, currency: z.literal("USD"), oppIds: z.array(z.string()).min(1), total: money });
export const Call = z.object({
  id: z.string(), accountId: z.string(), oppId: z.string().nullable(), date, title: z.string(),
  participants: z.array(z.object({ name: z.string(), org: z.string(), title: z.string() })).min(2),
  lines: z.array(z.object({ t: z.string().regex(/^\d{2}:\d{2}:\d{2}$/), speaker: z.string(), text: z.string().min(1) })).min(1),
});
export const EmailThread = z.object({
  id: z.string(), accountId: z.string().nullable(), oppId: z.string().nullable(), subject: z.string(),
  messages: z.array(z.object({ id: z.string(), from: z.string(), to: z.string(), date, body: z.string().min(1) })).min(1),
});
export const SlackMessage = z.object({ id: z.string(), channel: z.enum(["#deals", "#forecast", "#cs-escalations"]), author: z.string(), date: dateTime, text: z.string().min(1) });
export const Invoice = z.object({ id: z.string(), accountId: z.string(), date, amount: money, currency, status: z.enum(["paid", "open", "overdue"]), description: z.string() });
export const Booking = z.object({ oppId: z.string(), accountId: z.string(), closeDate: date, currency, subscription: money, services: money, oneTime: money });
export const Approval = z.object({ id: z.string(), oppId: z.string(), approvedPct: z.number().min(0).max(100), approver: z.string(), approverRole: z.string(), date, note: z.string() });
export const FxRate = z.object({ id: z.string(), base: currency, quote: currency, rate: z.number().positive(), asOf: date });
export const Contract = z.object({
  id: z.string(), accountId: z.string(), oppId: z.string().nullable(), title: z.string(), currency,
  start: date, termMonths: z.number().int().positive(), annualValue: money,
  ramp: z.array(z.object({ year: z.number().int().positive(), from: date, to: date, amount: money })).nullable(),
  renewalDate: date, status: z.enum(["signed", "unsigned"]), signedDate: date.nullable(), covers: z.array(z.string()), note: z.string(),
});
export const UsageWeek = z.object({ accountId: z.string(), week: date, wau: z.number().int().nonnegative(), sso: z.number().int().nonnegative(), mfa: z.number().int().nonnegative(), accessReviews: z.number().int().nonnegative() });
export const Submission = z.object({
  id: z.string(), week: date, submitterId: z.string(), role: z.enum(["rep", "manager"]), forRepId: z.string(),
  commit: money, bestCase: money, pipeline: money, note: z.string(),
});
export const PlaybookRule = z.object({ id: z.string(), title: z.string(), text: z.string(), owner: z.string(), updated: date });
export const MatrixRow = z.object({ id: z.string(), upToPct: z.number().positive(), approverRole: z.string(), approver: z.string() });
export const Quota = z.object({ id: z.string(), period: z.string(), scope: z.string(), amount: money.nullable(), note: z.string() });
export const DataOwner = z.object({ id: z.string(), topic: z.string(), owner: z.string(), team: z.string() });
export const GlossaryEntry = z.object({
  term: z.string(), key: z.enum(["arr", "bookings", "tcv", "commit", "churn"]), status: z.enum(["approved", "conflict"]), updated: date,
  definitions: z.array(z.object({ id: z.string(), text: z.string(), owner: z.string(), team: z.string(), status: z.enum(["approved", "proposed", "in use", "retired"]) })).min(1),
});

export const RevenueDataSchema = z.object({
  asOf: date,
  users: z.array(User), partners: z.array(Partner), accounts: z.array(Account),
  opportunities: z.array(Opportunity), rollups: z.array(Rollup),
  calls: z.array(Call), emails: z.array(EmailThread), slack: z.array(SlackMessage),
  invoices: z.array(Invoice), bookings: z.array(Booking), approvals: z.array(Approval), fx: z.array(FxRate),
  contracts: z.array(Contract), usage: z.array(UsageWeek), submissions: z.array(Submission),
  playbook: z.array(PlaybookRule), matrix: z.array(MatrixRow), quotas: z.array(Quota), owners: z.array(DataOwner),
  glossary: z.array(GlossaryEntry),
});

/** Checks the data's shape, then the links between records (every id points at something real). */
export function validate(d: unknown) {
  const data = RevenueDataSchema.parse(d);
  const problems: string[] = [];
  const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
  const users = ids(data.users), accounts = ids(data.accounts), opps = ids(data.opportunities), partners = ids(data.partners);
  for (const o of data.opportunities) {
    if (!accounts.has(o.accountId)) problems.push(`${o.id}: unknown account ${o.accountId}`);
    if (!users.has(o.ownerId)) problems.push(`${o.id}: unknown owner ${o.ownerId}`);
    if (o.partnerId && !partners.has(o.partnerId)) problems.push(`${o.id}: unknown partner ${o.partnerId}`);
    if (o.services + o.oneTime > o.amount) problems.push(`${o.id}: services and one-time fees exceed the amount`);
  }
  for (const a of data.accounts) if (a.parentId && !accounts.has(a.parentId)) problems.push(`${a.id}: unknown parent ${a.parentId}`);
  for (const x of [...data.calls, ...data.emails]) if (x.accountId && !accounts.has(x.accountId)) problems.push(`${x.id}: unknown account`);
  for (const x of [...data.calls, ...data.emails, ...data.contracts]) if (x.oppId && !opps.has(x.oppId)) problems.push(`${x.id}: unknown opportunity ${x.oppId}`);
  for (const r of data.rollups) for (const id of r.oppIds) if (!opps.has(id)) problems.push(`${r.id}: unknown opportunity ${id}`);
  for (const a of data.approvals) if (!opps.has(a.oppId)) problems.push(`${a.id}: unknown opportunity`);
  for (const b of data.bookings) if (!opps.has(b.oppId)) problems.push(`booking ${b.oppId}: unknown opportunity`);
  for (const s of data.submissions) if (!users.has(s.submitterId) || !users.has(s.forRepId)) problems.push(`${s.id}: unknown person`);
  for (const u of data.usage) if (!accounts.has(u.accountId)) problems.push(`usage: unknown account ${u.accountId}`);
  if (problems.length) throw new Error(`Seed data problems:\n${problems.join("\n")}`);
  return data;
}
