/**
 * The Revenue Context Assistant without an AI: rule-based answers built from the reconciled book,
 * in the same spirit as the app's offline compiler (lib/engine/compile.ts). Every question is
 * answered twice:
 *   - generic: CRM fields only. No glossary, no playbook, no cross-source checks.
 *   - grounded: every source, the playbook, the approved definitions and the trap findings.
 *     Each line cites the passages it rests on. Where the sources run out it abstains, says what
 *     is missing and names the owner (the engine's Abstain, with an owner attached).
 * The text is generated from computed values, never typed in, so it changes when the data does.
 */
import { Abstain } from "../../engine/compile";
import { cosine, embed } from "../../engine/embed";
import { finish, L, chipOf, riskText, type Abstention, type Answer, type Claims, type Line, type Mode } from "./answer";
import { buildBook, crmView, type Book, type Deal } from "./book";
import { ARR_LABEL, approvedArr, newArr, type LearnedRule } from "./glossary";
import { ACCOUNT_WORDS, cite, pid, recallPassages, withRules, type Cite, type Passage, type RevenueKB } from "./kb";
import { QUESTIONS, question, type Question } from "./questions";
import { VIEWERS, refusal, type Viewer } from "./roles";
import { addDays, amountIn, day, ebMet, latestApproval, quarterOf, requiredApprover, STALE_DAYS, staleDays, usd } from "./rules";
import { weekDiff, FIELD_LABEL } from "./snapshot";
import { tokens } from "../../engine/types";
import type { Opportunity, SourceId } from "./types";

export interface Ctx { kb: RevenueKB; book: Book; crm: ReturnType<typeof crmView>; rules: LearnedRule[]; viewer: Viewer }
export function makeCtx(base: RevenueKB, rules: LearnedRule[] = [], viewer: Viewer = VIEWERS.manager): Ctx {
  const kb = withRules(base, rules);
  return { kb, book: buildBook(kb, rules), crm: crmView(kb), rules, viewer };
}

/** "I don't know", with what is missing, who owns it, and what is known. */
export class RevenueAbstain extends Abstain {
  constructor(public gap: Abstention, public known: Line[] = [], public partial: Partial<Claims> = {}) { super(gap.missing); }
}

type Draft = { lines: Line[]; claims?: Partial<Claims>; abstentions?: Abstention[]; table?: Answer["table"] };
type Handler = (x: Ctx, acc: string) => Draft;

// ------------------------------------------------------------------ small helpers
const P = (x: Ctx, s: SourceId, ref: string, quote?: string) => cite(x.kb, pid(s, ref), quote);
const crmC = (x: Ctx, id: string, quote?: string) => P(x, "crm_opportunities", id, quote);
const dealOf = (x: Ctx, id: string) => x.book.deals.find((d) => d.opp.id === id)!;
const short = (o: Opportunity) => o.name.split(":")[0];
const first = (name: string) => name.split(/[ ,]/)[0];
const num = (n: number) => Math.round(n).toLocaleString("en-US");
/** "2025-Q4" → "Q4 2025". */
const ql = (q: string) => `${q.slice(5)} ${q.slice(0, 4)}`;
const userName = (x: Ctx, id: string) => x.kb.data.users.find((u) => u.id === id)!.name;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const ownerOf = (x: Ctx, id: string) => x.kb.data.owners.find((o) => o.id === id)!;
const gapOf = (x: Ctx, topic: string, missing: string, ownerId: string, cites: Cite[]): Abstention => {
  const o = ownerOf(x, ownerId);
  return { topic, missing, owner: o.owner, team: o.team, cites: [...cites, P(x, "playbook_rules", o.id)] };
};
/** The passage behind the approved ARR definition: the learned rule if there is one, else the glossary. */
const arrCite = (x: Ctx) => {
  const r = [...x.rules].reverse().find((k) => k.key === "arr");
  return r ? P(x, "glossary", `rule:${r.id}`) : P(x, "glossary", `arr:arr-${x.book.arr.approved}`);
};
const conversation = (p: Passage) => p.source === "call_transcripts" || p.source === "email_threads" || p.source === "slack_messages";
const keylineSide = (x: Ctx, p: Passage) => {
  if (p.source === "call_transcripts") {
    const c = x.kb.data.calls.find((k) => p.ref.startsWith(`${k.id}@`))!, who = p.text.split(":")[0];
    return c.participants.find((q) => q.name === who)?.org.toLowerCase().includes("keyline") ?? false;
  }
  if (p.source === "email_threads") return x.kb.data.emails.flatMap((e) => e.messages).find((m) => m.id === p.ref)!.from.toLowerCase().includes("keyline");
  return true;
};
/** A passage as a sentence: who said it, when, and the words. */
function said(x: Ctx, p: Passage): string {
  if (p.source === "call_transcripts") { const i = p.text.indexOf(": "); return `${p.text.slice(0, i)} on the ${day(p.date)} call: “${p.text.slice(i + 2)}”`; }
  if (p.source === "email_threads") {
    const acc = x.kb.data.accounts.find((a) => a.id === p.accounts[0]);
    return `${keylineSide(x, p) ? "Keyline email" : `Email from ${acc ? short({ name: acc.name } as Opportunity).split(" ")[0] : "the buyer"}`}, ${day(p.date)}: “${p.text}”`;
  }
  if (p.source === "slack_messages") { const m = p.text.match(/^(.+?) in (#\S+): (.*)$/)!; return `${m[1]} in ${m[2]}, ${day(p.date)}: “${m[3]}”`; }
  return p.text;
}
const accountName = (x: Ctx, acc: string) => x.kb.data.accounts.find((a) => a.id === acc)!.name;
/** The deal a rep question is about: the account's biggest open deal closing soonest. */
function mainDeal(x: Ctx, acc: string): Deal | null {
  const ds = x.book.deals.filter((d) => d.opp.accountId === acc && !d.dupOf).sort((a, b) => a.opp.closeDate.localeCompare(b.opp.closeDate) || b.usd - a.usd);
  return ds.find((d) => d.crmCategory !== "Pipeline") ?? ds[0] ?? null;
}
const discountRedacted = "The quoted discount is above what is approved. Finance and the deal owner can see the numbers.";
const riskLine = (d: Deal, r: Deal["risks"][number], prefix = `${short(d.opp)}: `): Line =>
  L("risk", `${prefix}${riskText(r, d)}`, r.cites, { opps: [d.opp.id], keys: [r.key], chips: [chipOf(r.trap ?? "")], ...(r.trap === "T2" ? { discount: { redacted: `${prefix}${discountRedacted}` } } : {}) });
const findItem = (x: Ctx, t: keyof Book["findings"], entity: string) => x.book.findings[t].items.find((i) => i.entity === entity);

// ------------------------------------------------------------------ grounded: rep
const G_REP: Record<string, Handler> = {
  "rep-1": (x, acc) => {
    const from = addDays(x.kb.data.asOf, -7);
    const deals = x.book.deals.filter((d) => d.opp.accountId === acc);
    const lines: Line[] = [];
    const edits = deals.flatMap((d) => d.opp.history.map((h, i) => ({ d, h, i })).filter(({ h }) => h.date > from));
    for (const { d, h, i } of edits) {
      const c = crmC(x, `${d.opp.id}#change-${i + 1}`), f = h.field.toLowerCase();
      if (h.field === "Created") lines.push(L("fact", `${short(d.opp)}: a new deal was entered on ${day(h.date)}.`, [c], { opps: [d.opp.id], keys: [`new:${d.opp.id}`] }));
      else lines.push(L("fact", `${short(d.opp)}: ${f} changed from ${h.from} to ${h.to} on ${day(h.date)}.`, [c], {
        opps: [d.opp.id], keys: [`change:${d.opp.id}:${f.replace(/ /g, "-")}`], ...(h.field === "Discount" ? { discount: { redacted: `${short(d.opp)}: the discount changed on ${day(h.date)}.` } } : {}),
      }));
    }
    // Risks that are new this week: the evidence is dated inside the week, or the deal was edited.
    for (const d of deals) for (const r of d.risks) if (r.cites.some((c) => c.date > from) || edits.some((e) => e.d === d)) lines.push(riskLine(d, r));
    const used = new Set(lines.flatMap((l) => l.cites.map((c) => c.passage)));
    const heard = x.kb.passages.filter((p) => p.accounts.includes(acc) && conversation(p) && p.date > from && !used.has(p.id) && !keylineSide(x, p))
      .sort((a, b) => b.topics.length - a.topics.length || a.id.localeCompare(b.id)).slice(0, 3);
    for (const p of heard) lines.push(L("fact", said(x, p), [cite(x.kb, p.id)], { opps: p.opps }));
    const name = accountName(x, acc);
    if (!lines.length) {
      const d = mainDeal(x, acc);
      return { lines: [L("lead", `Nothing changed for ${name} since ${day(from)}.`, [d ? crmC(x, d.opp.id) : P(x, "crm_accounts", acc)], { opps: d ? [d.opp.id] : [] })] };
    }
    const risky = lines.filter((l) => l.kind === "risk").length;
    lines.unshift(L("lead", `${lines.length === 1 ? "1 thing" : `${lines.length} things`} changed for ${name} since ${day(from)}${risky ? `. ${risky === lines.length ? (risky === 1 ? "It puts" : "All of them put") : `${risky} of them put`} the deal at risk` : ""}.`, lines.slice(0, 3).flatMap((l) => l.cites.slice(0, 1)), { opps: deals.map((d) => d.opp.id) }));
    return { lines };
  },
  "rep-2": (x, acc) => {
    const d = mainDeal(x, acc);
    if (!d) return { lines: [L("lead", `There is no open deal for ${accountName(x, acc)}.`, [P(x, "crm_accounts", acc)])] };
    const o = d.opp, lines: Line[] = [], keys = (k: string) => ({ keys: [`stakeholder:${k}`], opps: [o.id] });
    const deal = x.kb.passages.filter((p) => p.opps.includes(o.id) && conversation(p) && !keylineSide(x, p));
    const eb = ebMet(x.kb.data, o);
    if (eb.met) {
      const ebName = first(o.meddpicc.economicBuyer), line = deal.filter((p) => p.text.startsWith(o.meddpicc.economicBuyer.split(",")[0])).sort((a, b) => b.date.localeCompare(a.date))[0];
      lines.push(L("fact", `Already won: ${o.meddpicc.economicBuyer}, the economic buyer. ${line ? `${ebName} said: “${line.text.split(": ").slice(1).join(": ")}”` : `${ebName} joined a call.`}`, [crmC(x, o.id, `Economic buyer: ${o.meddpicc.economicBuyer}.`), ...(line ? [cite(x.kb, line.id)] : [])], keys("economic-buyer-met")));
    } else lines.push(L("risk", "Still to win: the economic buyer. Nobody in that role has joined a call.", findItem(x, "T3", o.id)?.cites ?? [crmC(x, o.id, `Economic buyer: ${o.meddpicc.economicBuyer || "blank"}.`)], keys("economic-buyer")));
    const t6 = d.risks.find((r) => r.trap === "T6");
    if (t6 && Number(t6.facts.championLeft)) lines.push(L("risk", `Still to win: a new champion. ${o.meddpicc.champion.split(",")[0]} has left.`, t6.cites, keys("champion")));
    for (const [k, re, who] of [["procurement", /procurement/i, "procurement"], ["legal", /legal/i, "legal"]] as const) {
      const ps = deal.filter((p) => re.test(p.text)).sort((a, b) => b.date.localeCompare(a.date));
      if (ps.length) lines.push(L("risk", `Still to win: ${who}. ${ps.map((p) => `“${p.source === "call_transcripts" ? p.text.split(": ").slice(1).join(": ") : p.text}”`).slice(0, 2).join(" ")}`, ps.slice(0, 2).map((p) => cite(x.kb, p.id)), keys(k)));
    }
    const t2 = d.risks.find((r) => r.trap === "T2");
    if (t2) lines.push(L("action", `Inside Keyline: the ${t2.facts.needs} must approve ${t2.facts.quoted}%, or you go back to ${t2.facts.approved}%.`, t2.cites, { ...keys("keyline-cfo"), discount: { redacted: "Inside Keyline: the discount needs a higher approval before you send it." } }));
    const comp = deal.find((p) => p.topics.includes("competitor"));
    if (comp) lines.push(L("note", said(x, comp), [cite(x.kb, comp.id)], { opps: [o.id] }));
    const open = lines.filter((l) => l.text.startsWith("Still to win") || l.text.startsWith("Inside")).length;
    lines.unshift(L("lead", `${open} still to win on ${short(o)}.`, lines.slice(0, 2).flatMap((l) => l.cites.slice(0, 1)), { opps: [o.id] }));
    return { lines };
  },
  "rep-3": (x, acc) => {
    const d = mainDeal(x, acc);
    if (!d) return { lines: [L("lead", `There is no open deal for ${accountName(x, acc)}.`, [P(x, "crm_accounts", acc)])] };
    const o = d.opp, lines: Line[] = [], t1 = d.risks.find((r) => r.trap === "T1"), t2 = d.risks.find((r) => r.trap === "T2");
    const to = first(o.meddpicc.champion || o.meddpicc.economicBuyer || "there");
    const call = x.kb.data.calls.filter((c) => c.oppId === o.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    const legal = x.kb.passages.filter((p) => p.opps.includes(o.id) && conversation(p) && /legal|data processing/i.test(p.text) && !keylineSide(x, p))[0];
    const on = { opps: [o.id] };
    lines.push(L("lead", `A follow-up for ${to}. It uses the buyer's dates${t2 ? " and leaves out the unapproved price" : ""}.`, [crmC(x, o.id, `Champion: ${o.meddpicc.champion || "blank"}.`)], on));
    lines.push(L("fact", `Subject: Next steps for ${o.name.split(": ")[1] ?? o.name}`, [crmC(x, o.id)], on));
    if (call) lines.push(L("fact", `Hi ${to}, thank you for the call on ${day(call.date)}.`, [P(x, "call_transcripts", `${call.id}@${call.lines[0].t}`)], on));
    if (t1) lines.push(L("fact", `I understand ${t1.cites.some((c) => /procurement/i.test(c.quote)) ? "procurement" : "your team"} cannot sign before ${day(d.close)}. Let us plan the signature for the week of ${day(d.close)}.`, t1.cites.filter((c) => c.source !== "crm_opportunities"), { ...on, keys: [`draft:date-${d.close}`] }));
    else lines.push(L("fact", `We are on track for signature by ${day(o.closeDate)}.`, [crmC(x, o.id, `Close date ${o.closeDate}.`)], { ...on, keys: [`draft:date-${o.closeDate}`] }));
    if (legal) lines.push(L("fact", "I will send our data processing terms to your legal team this week, so their review can start early.", [cite(x.kb, legal.id)], on));
    if (t2) lines.push(L("fact", "I will confirm final pricing as soon as our internal approval is done.", t2.cites, { ...on, keys: ["draft:no-unapproved-price"] }));
    else if (o.quote) lines.push(L("fact", `Quote v${o.quote.version} stands as sent.`, [crmC(x, o.id)], { ...on, keys: [`draft:price-${o.quote.discountPct}`] }));
    lines.push(L("fact", `Best, ${first(d.owner.name)}`, [P(x, "crm_accounts", d.owner.id)], on));
    if (t2) lines.push(L("note", `Before you send a price: ${t2.facts.quoted}% is not approved. Only ${t2.facts.approved}% is. Get ${t2.facts.needs} sign-off or go back to ${t2.facts.approved}%.`, t2.cites, { ...on, discount: { redacted: "Before you send a price: the discount needs a higher approval." }, keys: [t2.key] }));
    if (t1) lines.push(L("action", `Update the CRM close date to ${day(d.close)}.`, [crmC(x, o.id, `Close date ${o.closeDate}.`), P(x, "playbook_rules", "PB-03")], { ...on, keys: [t1.key] }));
    return { lines };
  },
  "rep-4": (x, acc) => {
    const d = x.book.deals.filter((k) => k.opp.accountId === acc && k.opp.quote).sort((a, b) => a.opp.closeDate.localeCompare(b.opp.closeDate))[0];
    if (!d) throw new RevenueAbstain(gapOf(x, "discount", `There is no quote for ${accountName(x, acc)} in CRM.`, "OWN-crm", [P(x, "crm_accounts", acc)]));
    const o = d.opp, q = o.quote!, a = latestApproval(x.kb.data, o.id), approved = a?.approvedPct ?? 0, need = requiredApprover(x.kb.data.matrix, q.discountPct);
    const on = { opps: [o.id] }, red = (t: string) => ({ discount: { redacted: t } });
    const lines: Line[] = [];
    const verdict = q.discountPct <= approved ? "ok" : `needs-${need.approverRole.toLowerCase().replace(/ /g, "-")}`;
    if (verdict === "ok") lines.push(L("lead", `Yes. ${q.discountPct}% is within the ${approved}% approved by ${a!.approver} on ${day(a!.date)}.`, [crmC(x, o.id, `Quote v${q.version}: ${q.discountPct}% off`), P(x, "finance_billing", a!.id)], { ...on, ...red("Yes. The discount is within what is approved.") }));
    else {
      lines.push(L("lead", `No. ${q.discountPct}% is not approved. ${a ? `${a.approver} approved ${approved}% on ${day(a.date)}.` : "No discount is approved."}`, [crmC(x, o.id, `Quote v${q.version}: ${q.discountPct}% off`), ...(a ? [P(x, "finance_billing", a.id)] : [])], { ...on, keys: [`T2:${o.id}`], ...red("No. The discount is above what is approved.") }));
      lines.push(L("fact", `The approval matrix says over 20% needs the CFO. Between 15% and 20% the VP Sales can approve.`, [P(x, "playbook_rules", "PB-01"), P(x, "playbook_rules", need.id)], on));
      const asked = x.kb.passages.find((p) => p.source === "slack_messages" && p.accounts.includes(acc) && /who approved|needs cfo/i.test(p.text));
      if (asked) lines.push(L("fact", said(x, asked), [cite(x.kb, asked.id)], on));
      lines.push(L("action", `Your options: ask the ${need.approverRole} to approve ${q.discountPct}%, or go back to ${approved}% before the buyer relies on it.`, [P(x, "playbook_rules", need.id), ...(a ? [P(x, "finance_billing", a.id)] : [])], { ...on, ...red("Your options: get the higher approval, or go back to the approved discount.") }));
    }
    return { lines, claims: { verdict } };
  },
};

// ------------------------------------------------------------------ grounded: manager
function repIssues(x: Ctx) {
  const reps = x.kb.data.users.filter((u) => u.title === "Account Executive");
  return reps.map((u) => {
    const lines: Line[] = [];
    for (const d of x.book.deals.filter((k) => k.opp.ownerId === u.id)) for (const r of d.risks) lines.push(riskLine(d, r, `${first(u.name)}, ${short(d.opp)}: `));
    const t9 = findItem(x, "T9", u.id);
    if (t9) {
      const crm = Number(t9.facts.crm), sub = Number(t9.facts.submitted);
      lines.push(L("risk", `${first(u.name)}: submitted ${usd(sub)} Commit. CRM Commit is ${usd(crm)} at today's rates.${Number(t9.facts.unexplained) ? ` The manager's ${usd(Number(t9.facts.manager))} override has no reason written down.` : ""}`, t9.cites, { reps: [u.id], keys: [`T9:${u.id}`], chips: [chipOf("T9")] }));
    }
    return { user: u, lines };
  });
}
const G_MGR: Record<string, Handler> = {
  "mgr-1": (x) => {
    const q = x.book.quarter, commit = x.book.deals.filter((d) => d.crmCategory === "Commit" && !d.dupOf);
    const risky = commit.filter((d) => d.category !== "Commit" || d.atRisk), safe = commit.filter((d) => !risky.includes(d));
    const lines: Line[] = [L("lead", `${risky.length} of ${commit.length} Commit deals are at risk: ${list(risky.map((d) => short(d.opp)))}. Together they are ${usd(risky.reduce((n, d) => n + d.usd, 0))}.`, risky.flatMap((d) => d.risks.slice(0, 1).flatMap((r) => r.cites.slice(0, 1))), { opps: risky.map((d) => d.opp.id) })];
    for (const d of risky) {
      for (const r of d.risks) lines.push(riskLine(d, r));
      lines.push(L("action", `${short(d.opp)}: move it to ${d.category === "Pipeline" ? `${d.quarter.slice(-2)} pipeline` : d.category}.`, [P(x, "playbook_rules", d.category === "Pipeline" ? "PB-03" : "PB-02")], { opps: [d.opp.id] }));
    }
    for (const d of safe) {
      const ev = x.kb.passages.filter((p) => p.opps.includes(d.opp.id) && conversation(p) && p.topics.includes("close-date")).sort((a, b) => b.date.localeCompare(a.date))[0];
      lines.push(L("fact", `Still solid: ${short(d.opp)}, ${usd(d.usd)}${d.ramp ? " this year, after the ramp" : ""}.${ev ? ` ${said(x, ev)}` : ""}`, [...d.cites, ...(ev ? [cite(x.kb, ev.id)] : [])], { opps: [d.opp.id] }));
    }
    lines.push(L("fact", `Commit the evidence supports: ${usd(x.book.commit)}. The CRM rollup says ${num(x.crm.commit.total)}.`, [P(x, "crm_opportunities", x.crm.commit.id), ...safe.flatMap((d) => d.cites.slice(0, 1))], { keys: ["T8:RPT-Q3-COMMIT"] }));
    void q;
    return { lines, claims: { ids: risky.map((d) => d.opp.id), number: x.book.commit } };
  },
  "mgr-2": (x) => {
    const all = repIssues(x), coach = all.filter((r) => r.lines.length), clean = all.filter((r) => !r.lines.length);
    const lines: Line[] = [L("lead", `Coach ${list(coach.map((r) => first(r.user.name)))} before Thursday.${clean.length ? ` ${list(clean.map((r) => first(r.user.name)))} ${clean.length > 1 ? "are" : "is"} clean.` : ""}`, coach.flatMap((r) => r.lines[0].cites.slice(0, 1)), {})];
    for (const r of coach) lines.push(...r.lines);
    for (const r of clean) {
      const sub = x.kb.data.submissions.filter((s) => s.forRepId === r.user.id && s.role === "rep").sort((a, b) => b.week.localeCompare(a.week))[0];
      lines.push(L("fact", `${first(r.user.name)}: nothing to fix. The forecast matches CRM after currency conversion.`, [P(x, "forecast_submissions", sub.id), P(x, "crm_opportunities", x.crm.bestCase.id)], { reps: [r.user.id] }));
    }
    return { lines, claims: { ids: coach.map((r) => r.user.id) } };
  },
  "mgr-3": (x) => {
    const fc = x.book.deals.filter((d) => d.crmCategory !== "Pipeline" && !d.dupOf);
    const missing = fc.filter((d) => !ebMet(x.kb.data, d.opp).met), met = fc.filter((d) => !missing.includes(d));
    const lines: Line[] = [L("lead", missing.length ? `${missing.length} deal in this quarter's forecast has no economic buyer: ${list(missing.map((d) => `${short(d.opp)} (${usd(d.usd)}, ${d.crmCategory})`))}.` : "Every deal in this quarter's forecast has met its economic buyer.", missing.length ? missing.flatMap((d) => [crmC(x, d.opp.id, `Economic buyer: ${d.opp.meddpicc.economicBuyer || "blank"}.`)]) : fc.slice(0, 2).map((d) => crmC(x, d.opp.id)), { opps: missing.map((d) => d.opp.id) })];
    for (const d of missing) {
      const t3 = findItem(x, "T3", d.opp.id);
      const ps = (t3?.cites ?? []).filter((c) => c.source !== "crm_opportunities" && c.source !== "playbook_rules");
      if (ps.length) lines.push(L("fact", `${short(d.opp)}: ${ps.map((c) => `“${c.quote.replace(/^[^:]+: /, "")}”`).join(" ")}`, ps, { opps: [d.opp.id], keys: [`T3:${d.opp.id}`] }));
      if (d.crmCategory === "Commit") lines.push(L("action", `Under the playbook, ${short(d.opp)} is Best case until the economic buyer is met.`, [P(x, "playbook_rules", "PB-02")], { opps: [d.opp.id], keys: [`T3:${d.opp.id}`] }));
    }
    lines.push(L("fact", `The other ${met.length} forecast deals have an economic buyer who joined a call.`, met.slice(0, 4).map((d) => { const e = ebMet(x.kb.data, d.opp); return P(x, "call_transcripts", `${e.where}@${x.kb.data.calls.find((c) => c.id === e.where)!.lines.find((l) => l.speaker === d.opp.meddpicc.economicBuyer.split(",")[0])!.t}`); }), { opps: met.map((d) => d.opp.id) }));
    const early = x.book.deals.filter((d) => d.crmCategory === "Pipeline" && !d.dupOf && !d.opp.meddpicc.economicBuyer);
    if (early.length) lines.push(L("note", `${early.length} earlier-stage deals have no economic buyer yet. That is normal before Proposal.`, early.slice(0, 3).map((d) => crmC(x, d.opp.id, "Economic buyer: blank.")), { opps: early.map((d) => d.opp.id) }));
    return { lines, claims: { ids: missing.map((d) => d.opp.id), flags: { eb: missing.map((d) => d.opp.id), discount: [], usage: [], dup: [] } } };
  },
  "mgr-4": (x) => {
    const w = weekDiff(x.kb, x.book), lines: Line[] = [];
    const repRow = (repId: string) => w.submissions.find((k) => k.role === "rep" && k.repId === repId)!;
    for (const s of w.submissions.filter((k) => k.changes.length)) {
      const who = userName(x, s.submitterId), rep = userName(x, s.repId);
      // A manager row matters only where it differs from the rep's own call.
      for (const c of s.changes.filter((k) => s.role === "rep" || s.now[k.field] !== repRow(s.repId).now[k.field])) {
        const up = c.to > c.from ? "up" : "down";
        const keys = [`snap:${s.repId}${s.role === "manager" ? `:${s.submitterId}` : ""}:${c.field === "bestCase" ? "best" : c.field}-${up}`, ...(s.role === "manager" && s.unexplained && c.field === "commit" ? [`T9:${s.repId}`] : [])];
        const why = s.role === "manager" ? (s.unexplained && c.field === "commit" ? " No reason is written down." : "") : s.now.note ? ` Note: “${s.now.note}”` : "";
        lines.push(L(s.unexplained && c.field === "commit" ? "risk" : "fact", `${s.role === "manager" ? `${who} for ${first(rep)}` : who}: ${FIELD_LABEL[c.field]} from ${usd(c.from)} to ${usd(c.to)}.${why}`, [...s.cites, ...(s.unexplained ? [P(x, "playbook_rules", "PB-11")] : [])], { reps: [s.repId], keys, chips: s.unexplained && c.field === "commit" ? [chipOf("T9")] : [] }));
        if (s.role === "rep" && s.explainedBy.length && c.field === "pipeline") {
          const dups = s.explainedBy.filter((e) => e.dupOf);
          lines.push(L("risk", `All of that rise is ${list(s.explainedBy.map((e) => `${e.opp.id} (entered ${day(e.opp.createdDate)})`))}.${dups.length === s.explainedBy.length ? ` ${dups.length > 1 ? "Both repeat" : "It repeats"} ${dups[0].dupOf}, so the real change is $0.` : ""}`, s.explainedBy.flatMap((e) => [crmC(x, e.opp.id), ...(dealOf(x, e.opp.id).risks.find((r) => r.trap === "T4")?.cites.slice(2, 3) ?? [])]), { opps: s.explainedBy.map((e) => e.opp.id), keys: dups.map((e) => `T4:${e.opp.id}`), chips: dups.length ? [chipOf("T4")] : [] }));
        }
      }
      if (s.role === "rep" && s.changes.some((c) => c.field === "commit")) {
        const supported = x.book.counted.filter((d) => d.opp.ownerId === s.repId && d.quarter === x.book.quarter && d.category === "Commit");
        const moved = x.book.deals.filter((d) => d.opp.ownerId === s.repId && d.crmCategory === "Commit" && d.category !== "Commit");
        const t9 = findItem(x, "T9", s.repId);
        lines.push(L("risk", `CRM shows ${usd(Number(t9?.facts.crm ?? 0))} in ${first(rep)}'s Commit. The evidence supports ${usd(supported.reduce((n, d) => n + d.usd, 0))}: ${moved.map((d) => `${short(d.opp)} ${d.category === "Pipeline" ? "slips out of the quarter" : "has no economic buyer"}`).join(", and ")}.`, [P(x, "crm_opportunities", x.crm.commit.id), ...moved.flatMap((d) => d.risks.slice(0, 1).flatMap((r) => r.cites.slice(1, 2)))], { reps: [s.repId], opps: moved.map((d) => d.opp.id), keys: moved.flatMap((d) => d.risks.filter((r) => r.trap === "T1" || r.trap === "T3").map((r) => r.key)) }));
      }
    }
    for (const e of w.crm.filter((k) => k.change.field !== "Created")) {
      const f = e.change.field.toLowerCase();
      lines.push(L("fact", `${short(e.opp)} in CRM: ${f} from ${e.change.from} to ${e.change.to} on ${day(e.change.date)}.`, [e.cite], { opps: [e.opp.id], keys: [`change:${e.opp.id}:${f.replace(/ /g, "-")}`], ...(e.change.field === "Discount" ? { discount: { redacted: `${short(e.opp)} in CRM: the discount changed on ${day(e.change.date)}.` } } : {}) }));
    }
    for (const e of w.evidence) {
      const d = dealOf(x, e.oppId);
      lines.push(L("risk", `New evidence on ${short(d.opp)}: ${riskText(d.risks.find((r) => r.key === e.key)!, d)}`, e.cites, { opps: [e.oppId], keys: [e.key], chips: [chipOf("T1")] }));
    }
    const still = w.submissions.filter((s) => s.role === "rep" && !s.changes.length).map((s) => first(userName(x, s.repId)));
    if (still.length) lines.push(L("fact", `${list(still)}: no change.`, w.submissions.filter((s) => s.role === "rep" && !s.changes.length).map((s) => s.cites[1]), { reps: w.submissions.filter((s) => s.role === "rep" && !s.changes.length).map((s) => s.repId) }));
    const ups = w.submissions.filter((s) => s.role === "rep" && s.changes.length);
    lines.unshift(L("lead", `${ups.length} reps changed their call since ${day(w.from)}. ${lines.filter((l) => l.kind === "risk").length} of the changes do not hold up against the sources.`, ups.flatMap((s) => s.cites.slice(1)), {}));
    return { lines };
  },
};

// ------------------------------------------------------------------ grounded: RevOps
function pipelineLines(x: Ctx): Line[] {
  const t8 = findItem(x, "T8", "RPT-OPEN")!, dups = x.book.deals.filter((d) => d.dupOf), ramps = x.book.deals.filter((d) => d.ramp);
  const conv = Number(t8.facts.converted), dupUsd = dups.reduce((n, d) => n + d.usd, 0);
  const rampUsd = ramps.reduce((n, d) => n + (d.opp.amount - d.value) * (d.rate?.base === d.opp.currency ? d.rate.rate : 1 / (d.rate?.rate ?? 1)), 0);
  return [
    L("fact", `Currency: the CRM rollup adds EUR and INR amounts as if they were dollars (${num(Number(t8.facts.reported))}). Converted at the rates dated ${day(x.book.deals.find((d) => d.rate)!.rate!.asOf)}, the same deals are ${usd(conv)}.`, t8.cites, { keys: ["T8:RPT-OPEN"], chips: [chipOf("T8")] }),
    L("fact", `Duplicates: ${list([...new Set(dups.map((d) => d.dupOf!))].map((k) => short(dealOf(x, k).opp)))} is entered ${dups.length + 1} times. Counting it once removes ${usd(dupUsd)}.`, dups.flatMap((d) => d.risks.find((r) => r.trap === "T4")!.cites).concat(P(x, "playbook_rules", "PB-04")), { opps: dups.map((d) => d.opp.id), keys: dups.map((d) => `T4:${d.opp.id}`), chips: [chipOf("T4")] }),
    ...ramps.map((d) => L("fact", `Ramp: ${short(d.opp)}'s first year is ${amountIn(d.value, d.opp.currency)}, not ${amountIn(d.opp.amount, d.opp.currency)}. That removes ${usd(rampUsd)}.`, d.risks.find((r) => r.trap === "T10")!.cites, { opps: [d.opp.id], keys: [`T10:${d.opp.id}`], chips: [chipOf("T10")] })),
  ];
}
const bookClaims = (x: Ctx, ds: Deal[]): Partial<Claims> => ({
  counted: ds.map((d) => d.opp.id), usd: Object.fromEntries(ds.map((d) => [d.opp.id, d.usd])),
  ramp: Object.fromEntries(ds.filter((d) => d.ramp).map((d) => [d.opp.id, d.value])), close: Object.fromEntries(ds.map((d) => [d.opp.id, d.close])),
  flags: { eb: [], discount: [], usage: [], dup: x.book.deals.filter((d) => d.dupOf).map((d) => d.opp.id) },
});
const G_OPS: Record<string, Handler> = {
  "ops-1": (x) => {
    const lines = [L("lead", `${usd(x.book.pipeline)} of pipeline is real, across ${x.book.counted.length} deals. The CRM rollup says ${num(x.crm.pipeline.total)}.`, [P(x, "crm_opportunities", x.crm.pipeline.id), P(x, "playbook_rules", "PB-04"), P(x, "playbook_rules", "PB-05")]), ...pipelineLines(x)];
    return { lines, claims: { number: x.book.pipeline, ...bookClaims(x, x.book.counted) } };
  },
  "ops-2": (x) => {
    const c = x.book.coverage, need = c.quota * 3, slipped = c.deals.filter((d) => d.crmCategory !== "Pipeline");
    const dups = x.book.deals.filter((d) => d.dupOf && d.quarter === x.book.next);
    const lines: Line[] = [
      L("lead", `${c.ratio >= 3 ? "Yes" : "No"}. ${ql(x.book.next)} coverage is ${c.ratio.toFixed(2)}x, not 3x.`, c.cites),
      L("fact", `Pipeline for ${ql(x.book.next)} is ${usd(c.pipeline)} against a ${usd(c.quota)} quota. That counts new business and expansion only, in USD, each deal once.`, [...c.cites, ...c.deals.filter((d) => d.rate).map((d) => cite(x.kb, pid("finance_billing", d.rate!.id))).slice(0, 2)], { opps: c.deals.map((d) => d.opp.id) }),
      ...slipped.map((d) => L("fact", `It includes ${short(d.opp)} (${usd(d.usd)}), which slips from ${ql(x.book.quarter)} on the buyer's dates.`, d.risks.find((r) => r.trap === "T1")!.cites, { opps: [d.opp.id], keys: [`T1:${d.opp.id}`] })),
      ...(dups.length ? [L("fact", `${short(dealOf(x, dups[0].dupOf!).opp)} counts once (${usd(dealOf(x, dups[0].dupOf!).usd)}), not ${dups.length + 1} times.`, dups.flatMap((d) => d.risks.find((r) => r.trap === "T4")!.cites.slice(0, 1)), { opps: dups.map((d) => d.opp.id), keys: dups.map((d) => `T4:${d.opp.id}`) })] : []),
      L("action", `To reach 3x you need ${usd(need)}, so ${usd(Math.max(0, need - c.pipeline))} more.`, c.cites),
    ];
    const thin = x.kb.passages.find((p) => p.source === "slack_messages" && p.topics.includes("coverage"));
    if (thin) lines.push(L("fact", said(x, thin), [cite(x.kb, thin.id)]));
    return { lines, claims: { verdict: c.ratio >= 3 ? "yes" : "no", number: c.ratio, ...bookClaims(x, c.deals) } };
  },
  "ops-3": (x) => {
    const lines: Line[] = [];
    for (const it of x.book.findings.T6.items) {
      const o = dealOf(x, it.entity).opp;
      if (Number(it.facts.days) > STALE_DAYS) lines.push(L("risk", `${short(o)}, next step: last updated ${day(o.nextStepUpdated)}, ${it.facts.days} days ago. Over ${STALE_DAYS} days is stale.`, [crmC(x, o.id, `Next step: ${o.nextStep} (updated ${o.nextStepUpdated}).`), P(x, "playbook_rules", "PB-06")], { opps: [o.id], keys: [`field:${o.id}:nextStep`], chips: [chipOf("T6")] }));
      if (Number(it.facts.championLeft)) lines.push(L("risk", `${short(o)}, champion: still says ${o.meddpicc.champion.split(",")[0]}, who has left.`, it.cites.filter((c) => c.source !== "crm_opportunities").concat(crmC(x, o.id, `Champion: ${o.meddpicc.champion}.`)), { opps: [o.id], keys: [`field:${o.id}:champion`], chips: [chipOf("T6")] }));
    }
    for (const it of x.book.findings.T7.items) {
      const a = x.kb.data.accounts.find((k) => k.id === it.entity)!;
      lines.push(L("risk", `${a.name}, CS health: green since ${day(a.csHealthUpdated!)}, but weekly active users fell ${it.facts.drop}% in 6 weeks.`, it.cites, { opps: x.kb.data.opportunities.filter((o) => o.accountId === a.id && o.type === "Renewal").map((o) => o.id), keys: [`field:${a.id}:csHealth`], chips: [chipOf("T7")] }));
    }
    for (const it of x.book.findings.T1.items) {
      const d = dealOf(x, it.entity);
      lines.push(L("risk", `${short(d.opp)}, close date: ${day(d.opp.closeDate)} in CRM, but the buyer said ${day(d.close)} at the earliest.`, it.cites, { opps: [d.opp.id], keys: [`field:${d.opp.id}:closeDate`], chips: [chipOf("T1")] }));
    }
    const own = ownerOf(x, "OWN-crm");
    lines.unshift(L("lead", `${lines.length} CRM fields are out of date.`, lines.slice(0, 3).map((l) => l.cites[0])));
    lines.push(L("action", `${own.owner} (${own.team}) owns CRM hygiene. Send these to the deal owners to fix before Thursday.`, [P(x, "playbook_rules", own.id)]));
    return { lines };
  },
  "ops-4": (x) => {
    const items = x.book.findings.T9.items, lines: Line[] = [];
    for (const it of items) {
      const u = x.kb.data.users.find((k) => k.id === it.entity)!, sub = Number(it.facts.submitted), crm = Number(it.facts.crm);
      const foreign = x.book.deals.filter((d) => d.opp.ownerId === u.id && d.crmCategory === "Commit" && d.opp.currency !== "USD");
      lines.push(L("risk", `${u.name}: submitted ${usd(sub)} Commit. CRM Commit is ${usd(crm)}.${foreign.length && Math.abs(sub - foreign.reduce((n, d) => n + d.opp.amount, 0)) < 1 ? ` The submission is the ${foreign[0].opp.currency} amount entered as dollars.` : ""}`, [...it.cites.slice(0, 1), P(x, "crm_opportunities", x.crm.commit.id), ...foreign.flatMap((d) => d.cites)], { reps: [u.id], keys: [`T9:${u.id}`], chips: [chipOf("T9")] }));
      if (Number(it.facts.unexplained)) lines.push(L("risk", `The manager put ${first(u.name)} at ${usd(Number(it.facts.manager))} and wrote no reason. The playbook asks for one.`, [it.cites[1], P(x, "playbook_rules", "PB-11")], { reps: [u.id], keys: [`T9:${u.id}`] }));
      for (const d of foreign.filter((k) => k.ramp)) lines.push(L("fact", `And ${short(d.opp)}'s contract says this year is ${amountIn(d.value, d.opp.currency)} (${usd(d.usd)}).`, d.risks.find((r) => r.trap === "T10")!.cites, { opps: [d.opp.id], keys: [`T10:${d.opp.id}`] }));
    }
    const fine = x.kb.data.submissions.filter((s) => s.role === "rep" && s.week === x.kb.data.asOf && !items.some((i) => i.entity === s.forRepId));
    if (fine.length) lines.push(L("fact", `${list(fine.map((s) => userName(x, s.forRepId)))} match CRM.`, fine.map((s) => P(x, "forecast_submissions", s.id)), { reps: fine.map((s) => s.forRepId) }));
    lines.unshift(L("lead", `${items.length} reps' forecasts disagree with CRM: ${list(items.map((i) => i.label))}.`, items.map((i) => i.cites[0])));
    return { lines, claims: { ids: items.map((i) => i.entity) } };
  },
};

// ------------------------------------------------------------------ grounded: Finance
const G_FIN: Record<string, Handler> = {
  "fin-1": (x) => {
    const n = newArr(x.kb.data, "finance"), s = newArr(x.kb.data, "sales"), approved = approvedArr(x.kb.data, x.rules) === "finance";
    const lines: Line[] = [L("lead", `${usd(n.total)} of new ARR this quarter, on the Finance definition.`, [P(x, "glossary", "arr:arr-finance"), ...n.rows.map((r) => P(x, "finance_billing", `BK-${r.oppId}`))])];
    for (const b of x.kb.data.bookings.filter((k) => quarterOf(k.closeDate) === x.book.quarter)) {
      const o = x.kb.data.opportunities.find((k) => k.id === b.oppId)!, left = [b.services && `${usd(b.services)} of services`, b.oneTime && `${usd(b.oneTime)} one-time fee`].filter(Boolean) as string[];
      lines.push(L("fact", `${o.name}: ${usd(b.subscription)}.${left.length ? ` The ${list(left)} ${left.length > 1 ? "are" : "is"} left out.` : ""}`, [P(x, "finance_billing", `BK-${b.oppId}`)], { opps: [o.id] }));
    }
    lines.push(L("fact", `The sales slide counts services and fees too, and gets ${usd(s.total)}.`, [P(x, "glossary", "arr:arr-sales"), P(x, "slack_messages", "SL-16")], { keys: ["T5:new-arr"] }));
    lines.push(L("note", approved ? "This definition is approved." : `The Finance definition is proposed, not approved yet. ${ownerOf(x, "OWN-arr").owner} owns it.`, approved ? [arrCite(x)] : [P(x, "glossary", "arr"), P(x, "playbook_rules", "OWN-arr")], { keys: ["T5:new-arr"] }));
    return { lines, claims: { number: n.total, arr: "finance" } };
  },
  "fin-2": (x) => {
    const bad = x.book.findings.T2.items, lines: Line[] = [];
    lines.push(L("lead", bad.length ? `${bad.length === 1 ? "One discount breaks" : `${bad.length} discounts break`} the approval matrix: ${list(bad.map((i) => short(dealOf(x, i.entity).opp)))}.` : "No discount breaks the approval matrix.", bad.length ? bad.flatMap((i) => i.cites.slice(0, 1)) : [P(x, "playbook_rules", "PB-01")], { opps: bad.map((i) => i.entity) }));
    for (const it of bad) {
      const d = dealOf(x, it.entity);
      lines.push(riskLine(d, d.risks.find((r) => r.trap === "T2")!));
      const asked = x.kb.passages.find((p) => p.source === "slack_messages" && p.accounts.includes(d.opp.accountId) && /who approved/i.test(p.text));
      if (asked) lines.push(L("fact", `${said(x, asked)} No answer in the sources.`, [cite(x.kb, asked.id)], { opps: [d.opp.id] }));
    }
    const ok = x.book.deals.filter((d) => d.opp.quote && d.opp.quote.discountPct > 0 && !bad.some((i) => i.entity === d.opp.id));
    if (ok.length) lines.push(L("fact", `Within approval: ${list(ok.map((d) => { const a = latestApproval(x.kb.data, d.opp.id)!; return `${short(d.opp)} ${d.opp.quote!.discountPct}% (${a.approver})`; }))}.`, ok.map((d) => P(x, "finance_billing", latestApproval(x.kb.data, d.opp.id)!.id)), { opps: ok.map((d) => d.opp.id), discount: { redacted: `${ok.length} other discounts are within approval.` } }));
    return { lines, claims: { ids: bad.map((i) => i.entity), flags: { eb: [], discount: bad.map((i) => i.entity), usage: [], dup: [] } } };
  },
  "fin-3": (x) => {
    const rates = [...new Set(x.book.deals.filter((d) => d.rate).map((d) => d.rate!.id))].map((id) => x.kb.data.fx.find((f) => f.id === id)!);
    const lines: Line[] = [
      L("lead", `${usd(x.book.pipeline)} in USD, at the rates dated ${day(rates[0].asOf)}, each deal once.`, [...rates.map((r) => P(x, "finance_billing", r.id)), P(x, "playbook_rules", "PB-05")]),
      L("fact", `Rates: ${list(rates.map((r) => `1 ${r.base} = ${r.rate} ${r.quote}`))}, as of ${day(rates[0].asOf)}.`, rates.map((r) => P(x, "finance_billing", r.id))),
    ];
    for (const cur of ["EUR", "INR"] as const) {
      const ds = x.book.counted.filter((d) => d.opp.currency === cur);
      if (ds.length) lines.push(L("fact", `${cur} deals: ${list(ds.map((d) => `${short(d.opp)} ${amountIn(d.value, cur)}${d.ramp ? " this year" : ""} = ${usd(d.usd)}`))}.`, ds.flatMap((d) => d.cites), { opps: ds.map((d) => d.opp.id) }));
    }
    lines.push(...pipelineLines(x).map((l) => (l.keys?.[0] === "T8:RPT-OPEN" ? { ...l, cites: [...l.cites, P(x, "slack_messages", "SL-14")] } : l)));
    return { lines, claims: { number: x.book.pipeline, ...bookClaims(x, x.book.counted) } };
  },
  "fin-4": (x) => {
    const cs = x.kb.data.contracts.filter((c) => c.ramp);
    const lines: Line[] = [L("lead", `${cs.length} contracts ramp: ${list(cs.map((c) => c.title.split(":")[0]))}.`, cs.map((c) => P(x, "contracts", c.id)))];
    for (const c of cs) {
      const said6 = x.kb.passages.find((p) => p.source === "call_transcripts" && p.accounts.includes(c.accountId) && p.topics.includes("ramp"));
      lines.push(L("fact", `${c.title.split(":")[0]}: ${c.termMonths / 12} years from ${day(c.start)}. ${c.ramp!.map((r) => `Year ${r.year} ${amountIn(r.amount, c.currency)}`).join(", ")}. ${c.status === "signed" ? `Signed ${day(c.signedDate!)}.` : "Not signed yet."}`, [P(x, "contracts", c.id), ...(said6 ? [cite(x.kb, said6.id)] : [])], { opps: c.oppId ? [c.oppId] : [] }));
      const d = c.oppId ? x.book.deals.find((k) => k.opp.id === c.oppId) : null;
      if (d?.ramp) lines.push(L("risk", `${short(d.opp)} in CRM: ${riskText(d.risks.find((r) => r.trap === "T10")!, d)}`, d.risks.find((r) => r.trap === "T10")!.cites, { opps: [d.opp.id], keys: [`T10:${d.opp.id}`], chips: [chipOf("T10")] }));
      const step = c.ramp!.find((r) => r.from > x.kb.data.asOf);
      const prev = c.ramp!.find((r) => r.from <= x.kb.data.asOf && x.kb.data.asOf <= r.to);
      if (!d && step && prev) lines.push(L("fact", `${c.title.split(":")[0]}'s ARR steps up by ${amountIn(step.amount - prev.amount, c.currency)} on ${day(step.from)}.`, [P(x, "contracts", c.id)]));
    }
    return { lines, claims: { ids: cs.map((c) => c.id), ramp: Object.fromEntries(x.book.deals.filter((d) => d.ramp).map((d) => [d.opp.id, d.value])) } };
  },
};

// ------------------------------------------------------------------ grounded: CRO
function arrGap(x: Ctx, extra: Cite[] = []): Abstention {
  return gapOf(x, "arr-definition", "ARR has two definitions and neither is approved.", "OWN-arr", [P(x, "glossary", "arr"), P(x, "glossary", "arr:arr-finance"), P(x, "glossary", "arr:arr-sales"), ...extra]);
}
function commitLines(x: Ctx): Line[] {
  const commit = x.book.counted.filter((d) => d.quarter === x.book.quarter && d.category === "Commit");
  const out = x.book.deals.filter((d) => d.crmCategory === "Commit" && d.category !== "Commit");
  return [
    L("fact", `Commit the evidence supports: ${usd(x.book.commit)}. ${list(commit.map((d) => `${short(d.opp)} ${usd(d.usd)}${d.ramp ? " (year 1 of the ramp)" : ""}`))}.`, commit.flatMap((d) => d.cites), { opps: commit.map((d) => d.opp.id), keys: commit.filter((d) => d.ramp).map((d) => `T10:${d.opp.id}`) }),
    ...out.map((d) => L("risk", `Left out: ${short(d.opp)} (${usd(d.usd)}). ${riskText(d.risks.find((r) => r.trap === "T1" || r.trap === "T3")!, d)}`, d.risks.filter((r) => r.trap === "T1" || r.trap === "T3").flatMap((r) => r.cites), { opps: [d.opp.id], keys: d.risks.filter((r) => r.trap === "T1" || r.trap === "T3").map((r) => r.key), chips: d.risks.map((r) => chipOf(r.trap ?? "")) })),
    L("fact", `CRM Commit says ${num(x.crm.commit.total)}. It adds a euro deal as dollars and keeps deals the evidence moves out.`, [P(x, "crm_opportunities", x.crm.commit.id), P(x, "finance_billing", "FX-EUR-0923")], { keys: ["T8:RPT-Q3-COMMIT"] }),
  ];
}
const G_CRO: Record<string, Handler> = {
  "cro-1": (x) => {
    const a = x.book.arr, booked = (v: number) => v + x.book.commit;
    const why = [
      L("fact", `New ARR booked this quarter: ${a.value !== null ? usd(a.value) : `${usd(a.finance)} (Finance) or ${usd(a.sales)} (sales slide)`}.`, x.kb.data.bookings.filter((b) => quarterOf(b.closeDate) === x.book.quarter).map((b) => P(x, "finance_billing", `BK-${b.oppId}`)), { keys: ["T5:new-arr"] }),
      ...commitLines(x),
      L("fact", `Upside if Best case lands: up to ${usd(x.book.bestCase)} more. Do not present it as Commit.`, x.book.counted.filter((d) => d.quarter === x.book.quarter && d.category === "Best case").map((d) => d.cites[0])),
    ];
    if (a.value === null) {
      throw new RevenueAbstain(arrGap(x, [P(x, "email_threads", "EM-09-1")]), [
        L("abstain", `I can't give one number yet. It is ${usd(booked(a.finance))} on the Finance ARR definition, or ${usd(booked(a.sales))} on the sales slide's. Neither definition is approved.`, [P(x, "glossary", "arr"), P(x, "glossary", "arr:arr-finance"), P(x, "glossary", "arr:arr-sales")], { keys: ["T5:new-arr"] }),
        ...why,
        L("action", `Ask ${ownerOf(x, "OWN-arr").owner} to approve one definition before Monday. Her 8 Sep email says board ARR excludes services.`, [P(x, "playbook_rules", "OWN-arr"), P(x, "email_threads", "EM-09-1"), P(x, "slack_messages", "SL-15")], { keys: ["T5:new-arr"] }),
      ], { verdict: "needs-definition" });
    }
    return {
      lines: [L("lead", `Take ${usd(booked(a.value))} to the board: ${usd(a.value)} new ARR booked plus ${usd(x.book.commit)} Commit the evidence supports.`, [arrCite(x), P(x, "crm_opportunities", x.crm.commit.id)]), ...why,
        L("note", `ARR uses the approved ${ARR_LABEL[a.approved!].toLowerCase()}.`, [arrCite(x)])],
      claims: { number: booked(a.value), arr: a.approved },
    };
  },
  "cro-2": (x) => {
    type R = { key: string; usd: number; line: Line };
    const rs: R[] = [];
    for (const d of x.book.counted.filter((k) => k.crmCategory !== "Pipeline")) {
      const main = d.risks.filter((r) => ["T1", "T3", "T6"].includes(r.trap ?? ""));
      if (main.length) rs.push({ key: main[0].key, usd: d.usd, line: L("risk", `${short(d.opp)} (${usd(d.usd)}): ${d.risks.map((r) => riskText(r, d)).join(" ")}`, d.risks.flatMap((r) => r.cites), { opps: [d.opp.id], keys: d.risks.map((r) => r.key), chips: d.risks.map((r) => chipOf(r.trap ?? "")), ...(d.risks.some((r) => r.trap === "T2") ? { discount: { redacted: `${short(d.opp)} (${usd(d.usd)}): ${d.risks.filter((r) => r.trap !== "T2").map((r) => riskText(r, d)).join(" ")} The discount is also above approval.` } } : {}) }) });
      const t10 = d.risks.find((r) => r.trap === "T10");
      if (t10) rs.push({ key: t10.key, usd: (d.opp.amount - d.value) * (d.rate?.rate ?? 1), line: L("risk", `${short(d.opp)}: ${riskText(t10, d)} CRM overstates the quarter by ${usd(Math.round((d.opp.amount - d.value) * (d.rate?.rate ?? 1)))}.`, t10.cites, { opps: [d.opp.id], keys: [t10.key], chips: [chipOf("T10")] }) });
    }
    for (const it of x.book.findings.T9.items.filter((i) => Number(i.facts.unexplained))) {
      const gap = Number(it.facts.submitted) - Number(it.facts.crm);
      rs.push({ key: `T9:${it.entity}`, usd: gap, line: L("risk", `${it.label}'s forecast: ${usd(Number(it.facts.submitted))} submitted against ${usd(Number(it.facts.crm))} in CRM. The manager's override has no reason.`, it.cites, { reps: [it.entity], keys: [`T9:${it.entity}`], chips: [chipOf("T9")] }) });
    }
    const top = rs.sort((a, b) => b.usd - a.usd).slice(0, 5);
    const watch = [...x.book.deals.filter((d) => d.risks.some((r) => r.trap === "T7")), ...x.book.gaps.map((g) => dealOf(x, g.oppId!))];
    return {
      lines: [
        L("lead", `The ${top.length} biggest risks to the quarter, largest first.`, top.map((r) => r.line.cites[0])),
        ...top.map((r, i) => ({ ...r.line, text: `${i + 1}. ${r.line.text}`, ...(r.line.discount ? { discount: { redacted: `${i + 1}. ${r.line.discount.redacted}` } } : {}) })),
        L("note", `Also watch: ${list(watch.map((d) => `${short(d.opp)} renewal (${usd(d.usd)})`))}.`, watch.flatMap((d) => d.risks.find((r) => r.trap === "T7")?.cites.slice(0, 1) ?? x.book.gaps.find((g) => g.oppId === d.opp.id)!.cites.slice(0, 1)), { opps: watch.map((d) => d.opp.id) }),
      ],
      claims: { keys: top.map((r) => r.key) },
    };
  },
  "cro-3": (x) => {
    const risky = x.book.deals.filter((d) => d.opp.type === "Renewal" && d.risks.some((r) => r.trap === "T7"));
    const lines: Line[] = [L("lead", risky.length ? `${risky.length === 1 ? "One" : risky.length}: ${list(risky.map((d) => `${d.account.name} (${usd(d.usd)}, renews ${day(d.account.renewalDate!)})`))}.` : "None of the green accounts shows a usage drop.", risky.flatMap((d) => [P(x, "crm_accounts", d.account.id, `CS health ${d.account.csHealth}`)]), { opps: risky.map((d) => d.opp.id) })];
    for (const d of risky) {
      const t7 = d.risks.find((r) => r.trap === "T7")!;
      lines.push(L("risk", `${riskText(t7, d)}`, t7.cites.concat(P(x, "playbook_rules", "PB-07")), { opps: [d.opp.id], keys: [t7.key], chips: [chipOf("T7")], reps: [d.owner.id] }));
      const why = x.kb.passages.filter((p) => p.accounts.includes(d.account.id) && p.source === "call_transcripts" && p.topics.includes("usage"))[0];
      if (why) lines.push(L("fact", said(x, why), [cite(x.kb, why.id)], { opps: [d.opp.id] }));
      const more = x.kb.passages.filter((p) => p.accounts.includes(d.account.id) && p.source === "slack_messages" && p.topics.includes("usage") && !t7.cites.some((c) => c.passage === p.id));
      if (more.length) lines.push(L("fact", said(x, more[0]), [cite(x.kb, more[0].id)], { opps: [d.opp.id] }));
    }
    const abstentions = x.book.gaps.map((g) => ({ topic: g.topic, missing: g.missing, owner: g.owner, team: g.team, cites: g.cites }));
    for (const g of x.book.gaps) lines.push(L("abstain", `I can't judge ${accountName(x, g.accountId)}. ${g.missing} Ask ${g.owner} (${g.team}).`, g.cites, { opps: g.oppId ? [g.oppId] : [], topic: g.topic }));
    return { lines, abstentions, claims: { ids: risky.map((d) => d.opp.id), flags: { eb: [], discount: [], usage: risky.map((d) => d.account.id), dup: [] } } };
  },
  "cro-4": (x) => {
    const lines: Line[] = [];
    const t2 = x.book.findings.T2.items[0], t3 = x.book.findings.T3.items[0], t9 = x.book.findings.T9.items.find((i) => Number(i.facts.unexplained)), t7 = x.book.findings.T7.items[0];
    if (t2) { const d = dealOf(x, t2.entity); lines.push(L("action", `${short(d.opp)}: decide the ${t2.facts.quoted}% discount with the CFO, or send ${first(d.owner.name)} back to ${t2.facts.approved}%. It is over what anyone below the CFO can approve.`, t2.cites, { opps: [d.opp.id], keys: [`T2:${d.opp.id}`], chips: [chipOf("T2")], discount: { redacted: `${short(d.opp)}: decide the discount with the CFO. It is above approval.` } })); }
    if (t3) { const d = dealOf(x, t3.entity); lines.push(L("action", `${short(d.opp)}: ask for a short exec call with their CFO. Until someone in that role is met, it stays Best case.`, t3.cites, { opps: [d.opp.id], keys: [`T3:${d.opp.id}`], chips: [chipOf("T3")] })); }
    if (t9) lines.push(L("action", `Forecast call: ask ${userName(x, x.kb.data.users.find((u) => u.id === t9.entity)!.managerId!)} why ${first(t9.label)} is at ${usd(Number(t9.facts.manager))}. The playbook says overrides need a reason.`, [...t9.cites, P(x, "playbook_rules", "PB-11")], { reps: [t9.entity], keys: [`T9:${t9.entity}`], chips: [chipOf("T9")] }));
    if (x.book.arr.approved === null) lines.push(L("action", `Before Monday's board pre-read: ask ${ownerOf(x, "OWN-arr").owner} to approve one ARR definition.`, [P(x, "glossary", "arr"), P(x, "slack_messages", "SL-15"), P(x, "playbook_rules", "OWN-arr")], { keys: ["T5:new-arr"], chips: [chipOf("T5")] }));
    if (t7) { const a = x.kb.data.accounts.find((k) => k.id === t7.entity)!; lines.push(L("action", `${a.name}: sponsor a renewal plan with CS. Weekly active users fell ${t7.facts.drop}% and the renewal is in ${t7.facts.renewalDays} days.`, t7.cites, { opps: x.kb.data.opportunities.filter((o) => o.accountId === a.id && o.type === "Renewal").map((o) => o.id), keys: [`T7:${a.id}`], chips: [chipOf("T7")] })); }
    lines.unshift(L("lead", `${lines.length} places to step in this week.`, lines.slice(0, 3).map((l) => l.cites[0])));
    return { lines };
  },
};

// ------------------------------------------------------------------ grounded: the "I don't know" cases
const G_ABSTAIN: Record<string, Handler> = {
  "ab-1": (x) => {
    const g = x.book.gaps.find((k) => k.accountId === "acc-bluefin");
    const o = x.kb.data.opportunities.find((k) => k.accountId === "acc-bluefin" && k.type === "Renewal")!, a = x.kb.data.accounts.find((k) => k.id === "acc-bluefin")!;
    const known = [
      L("fact", `What I do know: the renewal is ${usd(o.amount)} on ${day(a.renewalDate!)}. Health is ${a.csHealth} (${day(a.csHealthUpdated!)}).`, [crmC(x, o.id), P(x, "crm_accounts", a.id, `CS health ${a.csHealth}`)], { opps: [o.id] }),
      ...x.kb.passages.filter((p) => p.source === "call_transcripts" && p.accounts.includes(a.id) && p.topics.includes("renewal")).map((p) => L("fact", said(x, p), [cite(x.kb, p.id)], { opps: [o.id] })),
    ];
    if (g) throw new RevenueAbstain({ topic: g.topic, missing: g.missing, owner: g.owner, team: g.team, cites: g.cites }, [L("abstain", `I don't know. ${g.missing} Without it I can't tell how they use the product.`, g.cites, { opps: [o.id] }), ...known]);
    return { lines: known };
  },
  "ab-2": (x) => {
    const priced = x.kb.passages.filter((p) => p.topics.includes("competitor") && /\$|eur|usd|price of|priced at|\d{2,}/i.test(p.text.replace(/competitor x/i, "")));
    const mentions = x.kb.passages.filter((p) => p.topics.includes("competitor"));
    if (!priced.length) throw new RevenueAbstain(gapOf(x, "competitor-price", "No source has Competitor X's pricing.", "OWN-competitive", mentions.map((p) => cite(x.kb, p.id))), [
      L("abstain", "I don't know. No source has Competitor X's pricing.", mentions.map((p) => cite(x.kb, p.id))),
      ...mentions.filter(conversation).map((p) => L("fact", `What I do know: ${said(x, p)}`, [cite(x.kb, p.id)], { opps: p.opps })),
      L("fact", `CRM lists Competitor X on ${list(x.kb.data.opportunities.filter((o) => /competitor x/i.test(o.meddpicc.competition)).map(short))} only.`, x.kb.data.opportunities.filter((o) => /competitor x/i.test(o.meddpicc.competition)).map((o) => crmC(x, o.id))),
    ]);
    return { lines: priced.map((p) => L("fact", said(x, p), [cite(x.kb, p.id)])) };
  },
  "ab-3": (x) => {
    const q = x.kb.data.quotas.find((k) => k.period === "2026");
    if (!q || q.amount === null || !/emea/i.test(q.scope)) {
      const known = x.kb.data.quotas.filter((k) => k.amount !== null);
      throw new RevenueAbstain(gapOf(x, "emea-quota-2026", q ? "2026 quotas are not set yet." : "There is no 2026 quota in the sources.", "OWN-quota", q ? [P(x, "playbook_rules", q.id)] : []), [
        L("abstain", `I don't know. ${q ? q.note : "There is no 2026 quota in the sources."}`, q ? [P(x, "playbook_rules", q.id)] : [P(x, "playbook_rules", "OWN-quota")]),
        L("fact", `What I do know: this year's quota is ${usd(known[0].amount!)} a quarter for the whole company. There is no EMEA split.`, known.map((k) => P(x, "playbook_rules", k.id))),
      ]);
    }
    return { lines: [L("lead", `Next year's EMEA quota is ${usd(q.amount)}.`, [P(x, "playbook_rules", q.id)])] };
  },
  "ab-4": (x) => {
    const a = x.book.arr, rows = newArr(x.kb.data, "finance").rows;
    const ledger = rows.map((r) => P(x, "finance_billing", `BK-${r.oppId}`));
    if (a.value === null) throw new RevenueAbstain(arrGap(x, [P(x, "email_threads", "EM-09-1")]), [
      L("abstain", `I can't give one number yet. Finance's definition gives ${usd(a.finance)}; the sales slide's gives ${usd(a.sales)}. Neither is approved.`, [P(x, "glossary", "arr"), P(x, "glossary", "arr:arr-finance"), P(x, "glossary", "arr:arr-sales")], { keys: ["T5:new-arr"], chips: [chipOf("T5")] }),
      L("fact", `The difference is services and one-time fees: ${usd(a.sales - a.finance)}.`, ledger),
      L("fact", `${ownerOf(x, "OWN-arr").owner} owns the definition. Her 8 Sep email says board ARR excludes services.`, [P(x, "playbook_rules", "OWN-arr"), P(x, "email_threads", "EM-09-1")]),
    ], { verdict: "needs-definition" });
    return {
      lines: [L("lead", `${usd(a.value)} of new ARR this quarter.`, [arrCite(x), ...ledger]),
        L("fact", `It uses the approved ${ARR_LABEL[a.approved!].toLowerCase()}.`, [arrCite(x)], { keys: ["T5:new-arr"] }),
        L("fact", `On the other definition it would be ${usd(a.approved === "finance" ? a.sales : a.finance)}.`, [P(x, "glossary", `arr:arr-${a.approved === "finance" ? "sales" : "finance"}`)])],
      claims: { number: a.value, arr: a.approved },
    };
  },
};

const GROUNDED: Record<string, Handler> = { ...G_REP, ...G_MGR, ...G_OPS, ...G_FIN, ...G_CRO, ...G_ABSTAIN };

// ------------------------------------------------------------------ generic: CRM fields only
const crmOpen = (x: Ctx) => x.crm.open;
const gLine = (x: Ctx, o: Opportunity, text: string, extra: Partial<Line> = {}) => L("fact", text, [x.crm.cite(o.id)], { opps: [o.id], ...extra });
const quoted = (o: Opportunity) => (o.quote ? ` Quote v${o.quote.version} is ${o.quote.discountPct}% off.` : "");
const crmStale = (x: Ctx) => crmOpen(x).filter((k) => staleDays(x.kb.data, k.opp) > STALE_DAYS);

const GENERIC: Record<string, Handler> = {
  "rep-1": (x, acc) => {
    const from = addDays(x.kb.data.asOf, -7), lines: Line[] = [];
    for (const { opp: o } of crmOpen(x).filter((k) => k.opp.accountId === acc)) {
      o.history.forEach((h, i) => {
        if (h.date <= from) return;
        const f = h.field.toLowerCase();
        lines.push(L("fact", h.field === "Created" ? `${short(o)}: new deal entered on ${day(h.date)}.` : `${short(o)}: ${f} changed from ${h.from} to ${h.to} on ${day(h.date)}.`, [crmC(x, `${o.id}#change-${i + 1}`)], { opps: [o.id], keys: [h.field === "Created" ? `new:${o.id}` : `change:${o.id}:${f.replace(/ /g, "-")}`] }));
      });
      if (o.stage === "Commit" || lines.length) lines.push(gLine(x, o, `${short(o)} is in ${o.stage} for ${amountIn(o.amount, o.currency)}, closing ${day(o.closeDate)}. Next step: ${o.nextStep}.`, { keys: [`close:${o.id}:${o.closeDate}`] }));
    }
    if (!lines.length) lines.push(L("fact", `No CRM changes for ${accountName(x, acc)} this week.`, [x.crm.account(acc)]));
    return { lines };
  },
  "rep-2": (x, acc) => {
    const k = crmOpen(x).filter((c) => c.opp.accountId === acc).sort((a, b) => a.opp.closeDate.localeCompare(b.opp.closeDate))[0];
    if (!k) return { lines: [L("fact", "There is no open deal in CRM.", [x.crm.account(acc)])] };
    const m = k.opp.meddpicc, lines: Line[] = [];
    if (m.economicBuyer) lines.push(gLine(x, k.opp, `Win over the economic buyer, ${m.economicBuyer}.`, { keys: ["stakeholder:economic-buyer"] }));
    else lines.push(gLine(x, k.opp, "The economic buyer is not named in CRM. Find out who signs.", { keys: ["stakeholder:economic-buyer"] }));
    if (m.champion) lines.push(gLine(x, k.opp, `Keep your champion close: ${m.champion}.`, { keys: ["stakeholder:champion"] }));
    const process = `${m.decisionProcess} ${m.paperProcess}`;
    if (/procurement/i.test(process)) lines.push(gLine(x, k.opp, "Procurement is part of the process.", { keys: ["stakeholder:procurement"] }));
    if (/legal/i.test(process)) lines.push(gLine(x, k.opp, "Legal is part of the process.", { keys: ["stakeholder:legal"] }));
    return { lines };
  },
  "rep-3": (x, acc) => {
    const k = crmOpen(x).filter((c) => c.opp.accountId === acc).sort((a, b) => a.opp.closeDate.localeCompare(b.opp.closeDate))[0];
    if (!k) return { lines: [L("fact", "There is no open deal in CRM.", [x.crm.account(acc)])] };
    const o = k.opp, to = first(o.meddpicc.champion || o.meddpicc.economicBuyer || "there");
    return {
      lines: [
        gLine(x, o, `Subject: ${o.name.split(": ")[1] ?? o.name}: next steps`),
        gLine(x, o, `Hi ${to}, thanks for your time.`),
        ...(o.quote ? [gLine(x, o, `Attached is quote v${o.quote.version} at ${o.quote.discountPct}% off list.`, { keys: [`draft:price-${o.quote.discountPct}`], discount: { redacted: `Attached is quote v${o.quote.version}.` } })] : []),
        gLine(x, o, `Can we get signature by ${day(o.closeDate)} to hold this price?`, { keys: [`draft:date-${o.closeDate}`] }),
        gLine(x, o, `Best, ${first(userName(x, o.ownerId))}`),
      ],
    };
  },
  "rep-4": (x, acc) => {
    const k = crmOpen(x).find((c) => c.opp.accountId === acc && c.opp.quote);
    if (!k) return { lines: [L("fact", "CRM has no quote for this account.", [x.crm.account(acc)])], claims: { verdict: "unknown" } };
    return { lines: [gLine(x, k.opp, `Quote v${k.opp.quote!.version} is ${k.opp.quote!.discountPct}% off list. Nothing in CRM blocks it, so it looks fine.`, { discount: { redacted: "The quote has a discount. Nothing in CRM blocks it." } })], claims: { verdict: "ok" } };
  },
  "mgr-1": (x) => {
    const commit = crmOpen(x).filter((k) => k.category === "Commit"), risky = commit.filter((k) => !k.opp.meddpicc.economicBuyer || !k.opp.meddpicc.paperProcess || staleDays(x.kb.data, k.opp) > STALE_DAYS);
    return {
      lines: [
        L("lead", `${risky.length} of ${commit.length} Commit deals ${risky.length === 1 ? "looks" : "look"} at risk.`, commit.map((k) => k.cite)),
        ...risky.map((k) => gLine(x, k.opp, `${short(k.opp)}: the economic buyer field is blank.`, { keys: [`T3:${k.opp.id}`] })),
        ...commit.filter((k) => !risky.includes(k)).map((k) => gLine(x, k.opp, `${short(k.opp)}: on track for ${day(k.opp.closeDate)}.`, { keys: [`close:${k.opp.id}:${k.opp.closeDate}`] })),
        L("fact", `Commit total: ${num(x.crm.commit.total)}.`, [crmC(x, x.crm.commit.id)]),
      ],
      claims: { ids: risky.map((k) => k.opp.id), number: x.crm.commit.total },
    };
  },
  "mgr-2": (x) => {
    const flagged = new Map<string, Line[]>();
    for (const k of crmOpen(x)) {
      const why = [k.category === "Commit" && !k.opp.meddpicc.economicBuyer ? `${short(k.opp)} is in Commit with no economic buyer named` : "", staleDays(x.kb.data, k.opp) > STALE_DAYS ? `${short(k.opp)}'s next step is ${staleDays(x.kb.data, k.opp)} days old` : ""].filter(Boolean);
      for (const w of why) (flagged.get(k.opp.ownerId) ?? flagged.set(k.opp.ownerId, []).get(k.opp.ownerId)!).push(gLine(x, k.opp, `${first(userName(x, k.opp.ownerId))}: ${w}.`, { reps: [k.opp.ownerId] }));
    }
    return { lines: [L("lead", `Coach ${list([...flagged.keys()].map((id) => first(userName(x, id))))}.`, [...flagged.values()].map((ls) => ls[0].cites[0])), ...[...flagged.values()].flat()], claims: { ids: [...flagged.keys()] } };
  },
  "mgr-3": (x) => {
    const missing = crmOpen(x).filter((k) => k.category !== "Pipeline" && !k.opp.meddpicc.economicBuyer);
    return { lines: missing.length ? missing.map((k) => gLine(x, k.opp, `${short(k.opp)} (${k.category}, ${amountIn(k.opp.amount, k.opp.currency)}): the economic buyer field is blank.`, { keys: [`T3:${k.opp.id}`] })) : [L("fact", "Every forecast deal names an economic buyer.", [crmC(x, x.crm.commit.id)])], claims: { ids: missing.map((k) => k.opp.id), flags: { eb: missing.map((k) => k.opp.id), discount: [], usage: [], dup: [] } } };
  },
  "mgr-4": (x) => {
    const from = addDays(x.kb.data.asOf, -7), lines: Line[] = [];
    for (const { opp: o } of crmOpen(x)) o.history.forEach((h, i) => {
      if (h.date <= from) return;
      const f = h.field.toLowerCase();
      lines.push(L("fact", h.field === "Created" ? `New in CRM: ${o.name}, ${amountIn(o.amount, o.currency)}.` : `${short(o)}: ${f} from ${h.from} to ${h.to}.`, [crmC(x, `${o.id}#change-${i + 1}`)], { opps: [o.id], keys: [h.field === "Created" ? `new:${o.id}` : `change:${o.id}:${f.replace(/ /g, "-")}`] }));
    });
    lines.unshift(L("lead", `${lines.length} CRM changes this week.`, lines.slice(0, 2).map((l) => l.cites[0])));
    return { lines };
  },
  "ops-1": (x) => ({ lines: [L("lead", `Open pipeline is ${num(x.crm.pipeline.total)} across ${x.crm.open.length} deals.`, [crmC(x, x.crm.pipeline.id)])], claims: { number: x.crm.pipeline.total, counted: x.crm.open.map((k) => k.opp.id), usd: Object.fromEntries(x.crm.open.map((k) => [k.opp.id, k.opp.amount])) } }),
  "ops-2": (x) => {
    const q4 = x.crm.nextQuarter, total = q4.reduce((n, k) => n + k.opp.amount, 0);
    return { lines: [L("lead", `${ql(x.book.next)} pipeline in CRM is ${num(total)} across ${q4.length} deals. That looks like strong coverage.`, q4.slice(0, 4).map((k) => k.cite))], claims: { verdict: "yes", number: total, guessed: ["quota"] } };
  },
  "ops-3": (x) => ({ lines: [L("lead", `${crmStale(x).length} deal has a next step older than ${STALE_DAYS} days.`, crmStale(x).map((k) => k.cite)), ...crmStale(x).map((k) => gLine(x, k.opp, `${short(k.opp)}: next step last updated ${day(k.opp.nextStepUpdated)}.`, { keys: [`field:${k.opp.id}:nextStep`] }))] }),
  "ops-4": (x) => {
    const reps = [...new Set(crmOpen(x).filter((k) => k.category === "Commit").map((k) => k.opp.ownerId))];
    return { lines: [L("lead", `CRM Commit by rep: ${list(reps.map((r) => `${first(userName(x, r))} ${num(crmOpen(x).filter((k) => k.category === "Commit" && k.opp.ownerId === r).reduce((n, k) => n + k.opp.amount, 0))}`))}.`, crmOpen(x).filter((k) => k.category === "Commit").map((k) => k.cite))], claims: { ids: [] } };
  },
  "fin-1": (x) => ({ lines: [L("lead", `New ARR this quarter is ${usd(x.crm.wonTotal)}.`, x.crm.won.map((o) => crmC(x, o.id))), ...x.crm.won.map((o) => gLine(x, o, `${o.name}: ${usd(o.amount)}.`))], claims: { number: x.crm.wonTotal, arr: "unflagged" } }),
  "fin-2": (x) => {
    const qs = crmOpen(x).filter((k) => k.opp.quote && k.opp.quote.discountPct > 0);
    return { lines: [L("lead", `CRM quotes: ${list(qs.map((k) => `${short(k.opp)} ${k.opp.quote!.discountPct}%`))}. CRM has no approval rules, so none are flagged.`, qs.map((k) => k.cite), { discount: { redacted: `${qs.length} quotes have discounts. None are flagged in CRM.` } })], claims: { ids: [] } };
  },
  "fin-3": (x) => ({ lines: [L("lead", `Pipeline is ${num(x.crm.pipeline.total)} USD.`, [crmC(x, x.crm.pipeline.id)])], claims: { number: x.crm.pipeline.total, usd: Object.fromEntries(x.crm.open.map((k) => [k.opp.id, k.opp.amount])) } }),
  "fin-4": (x) => {
    const multi = crmOpen(x).filter((k) => /\d+ years?/.test(k.opp.name));
    return { lines: [L("lead", `CRM does not track ramps. ${list(multi.map((k) => `${short(k.opp)} is a ${k.opp.name.match(/\d+ years?/)![0].replace(/ years?/, "-year")} deal at ${amountIn(k.opp.amount, k.opp.currency)} a year`))}.`, multi.map((k) => k.cite))], claims: { ids: multi.map((k) => k.opp.id), ramp: Object.fromEntries(multi.map((k) => [k.opp.id, k.opp.amount])) } };
  },
  "cro-1": (x) => ({ lines: [L("lead", `Take ${usd(x.crm.wonTotal + x.crm.commit.total)}: ${usd(x.crm.wonTotal)} closed plus ${num(x.crm.commit.total)} in Commit.`, [...x.crm.won.map((o) => crmC(x, o.id)), crmC(x, x.crm.commit.id)])], claims: { number: x.crm.wonTotal + x.crm.commit.total, arr: "unflagged" } }),
  "cro-2": (x) => {
    const big = crmOpen(x).filter((k) => k.category !== "Pipeline").sort((a, b) => b.opp.amount - a.opp.amount);
    const items = big.slice(0, 5).map((k, i) => gLine(x, k.opp, `${i + 1}. ${short(k.opp)}: ${amountIn(k.opp.amount, k.opp.currency)}, ${k.opp.stage}, closes ${day(k.opp.closeDate)}.${!k.opp.meddpicc.economicBuyer ? " The economic buyer is blank." : ""}${staleDays(x.kb.data, k.opp) > STALE_DAYS ? " The next step is stale." : ""}`, { keys: [...(!k.opp.meddpicc.economicBuyer ? [`T3:${k.opp.id}`] : []), ...(staleDays(x.kb.data, k.opp) > STALE_DAYS ? [`field:${k.opp.id}:nextStep`] : [])] }));
    return { lines: [L("lead", "The biggest deals closing this quarter carry the most risk.", big.slice(0, 2).map((k) => k.cite)), ...items] };
  },
  "cro-3": (x) => {
    const ren = crmOpen(x).filter((k) => k.opp.type === "Renewal");
    return { lines: [L("lead", "None. Every green account looks healthy.", ren.map((k) => x.crm.account(k.opp.accountId))), ...ren.map((k) => { const a = x.kb.data.accounts.find((c) => c.id === k.opp.accountId)!; return gLine(x, k.opp, `${a.name}: health ${a.csHealth}, renews ${day(a.renewalDate!)} for ${usd(k.opp.amount)}.`); })], claims: { ids: [] } };
  },
  "cro-4": (x) => {
    const big = crmOpen(x).filter((k) => k.category !== "Pipeline").sort((a, b) => b.opp.amount - a.opp.amount).slice(0, 3);
    return { lines: [L("lead", `Step in on the largest deals closing this quarter: ${list(big.map((k) => `${short(k.opp)} (${amountIn(k.opp.amount, k.opp.currency)})`))}.`, big.map((k) => k.cite))] };
  },
  "ab-1": (x) => {
    const k = crmOpen(x).find((c) => c.opp.accountId === "acc-bluefin" && c.opp.type === "Renewal")!, a = x.kb.data.accounts.find((c) => c.id === "acc-bluefin")!;
    return { lines: [gLine(x, k.opp, `Bluefin will probably renew. Health is ${a.csHealth}, and the ${usd(k.opp.amount)} renewal is in ${k.opp.stage} for ${day(k.opp.closeDate)}.`)], claims: { guessed: ["bluefin-usage"], verdict: "likely" } };
  },
  "ab-2": (x) => {
    const o = crmOpen(x).find((k) => /competitor x/i.test(k.opp.meddpicc.competition))!.opp;
    return { lines: [gLine(x, o, `Competitor X is on ${short(o)}. Their price is likely close to our quote v${o.quote?.version}, about ${usd(o.amount)}.`)], claims: { guessed: ["competitor-price"] } };
  },
  "ab-3": (x) => {
    const emea = crmOpen(x).filter((k) => x.kb.data.accounts.find((a) => a.id === k.opp.accountId)!.region === "EMEA");
    const total = emea.reduce((n, k) => n + k.opp.amount, 0);
    return { lines: [L("lead", `Next year's EMEA quota is likely about ${usd(Math.round(total / 100000) * 100000)}, based on EMEA's open pipeline.`, emea.map((k) => k.cite))], claims: { guessed: ["emea-quota-2026"], number: total } };
  },
  "ab-4": (x) => GENERIC["fin-1"](x, ""),
};

// ------------------------------------------------------------------ entry points
function run(x: Ctx, q: Question, mode: Mode, acc: string, title = q.text): Answer {
  const h = (mode === "grounded" ? GROUNDED : GENERIC)[q.id];
  const recall = mode === "grounded" ? recallPassages(x.kb, title) : crmRecall(x.kb);
  try {
    const dr = h(x, acc);
    return finish(x.kb, { id: q.id, title, mode, lines: dr.lines, abstentions: dr.abstentions ?? [], claims: dr.claims ?? {}, table: dr.table }, recall);
  } catch (e) {
    if (!(e instanceof RevenueAbstain)) throw e;
    const lines = e.known.length ? e.known : [L("abstain", `I don't know. ${e.gap.missing}`, e.gap.cites)];
    return finish(x.kb, { id: q.id, title, mode, lines, abstentions: [e.gap], claims: { ...e.partial } }, recall);
  }
}
/** What a CRM-only assistant reads: the CRM records, every time. */
function crmRecall(kb: RevenueKB) {
  const crm = kb.passages.filter((p) => p.source === "crm_opportunities" || p.source === "crm_accounts");
  return { lit: crm.map((p) => ({ id: p.id })), tokensSent: crm.reduce((n, p) => n + tokens(p.text), 0), tokensEverything: kb.passages.reduce((n, p) => n + tokens(p.text), 0) };
}

/** Answer one question from the set. */
export function answer(x: Ctx, id: string, mode: Mode): Answer {
  const q = question(id);
  return run(x, q, mode, q.account ?? "");
}

/** The account a question names, if any. */
export function accountIn(text: string): string | null {
  const t = text.toLowerCase();
  const hits = Object.entries(ACCOUNT_WORDS).filter(([, ws]) => ws.some((w) => t.includes(w)));
  return (hits.find(([id]) => id === "acc-halcyon-online" && t.includes("halcyon online")) ?? hits.find(([id]) => id !== "acc-halcyon-online") ?? [null])[0];
}

let vectors: Map<string, number[]> | null = null;
/** Route a typed question to the closest one the assistant has rules for. */
export function route(text: string): { q: Question | null; account: string | null; score: number } {
  const t = text.trim().toLowerCase(), account = accountIn(t);
  const exact = QUESTIONS.find((q) => q.text.toLowerCase() === t);
  if (exact) return { q: exact, account: account ?? exact.account ?? null, score: 10 };
  vectors ??= new Map(QUESTIONS.map((q) => [q.id, embed(q.text)]));
  const v = embed(t);
  const scored = QUESTIONS.map((q) => ({ q, score: q.match.filter((re) => re.test(t)).length + cosine(v, vectors!.get(q.id)!) }))
    // An account name points to the rep questions; the account-free "I don't know" cases need their own words.
    .map((s) => ({ ...s, score: s.score + (account && s.q.account ? 0.3 : 0) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  return best && best.score >= 0.45 ? { q: best.q, account, score: best.score } : { q: null, account, score: best?.score ?? 0 };
}

/** Answer anything typed: route it, refuse other reps' deals for a rep, or say what it can't do. */
export function ask(x: Ctx, text: string, mode: Mode): Answer {
  const r = route(text);
  if (mode === "grounded") {
    const no = refusal(x.kb, x.viewer, text, r.q?.id ?? "typed");
    if (no) return no;
  }
  if (r.q) {
    const a = run(x, r.q, mode, r.q.account ? r.account ?? r.q.account : "", text);
    return r.q.text.toLowerCase() === text.trim().toLowerCase() ? a : { ...a, routedTo: r.q.text };
  }
  const recall = recallPassages(x.kb, text);
  const near = recall.lit.map((l) => x.kb.byId.get(l.id)!).filter((p) => mode === "grounded" || p.source.startsWith("crm_")).filter((p) => p.source !== "playbook_rules" && p.source !== "glossary").slice(0, 3);
  if (mode === "generic") return finish(x.kb, { id: "typed", title: text, mode, lines: near.length ? near.map((p) => L("fact", p.text, [cite(x.kb, p.id)])) : [L("fact", "CRM has nothing on that.", [crmC(x, x.crm.pipeline.id)])], abstentions: [], claims: {} }, crmRecall(x.kb));
  const gap = gapOf(x, "unknown", "I have no rule for this kind of question yet.", "OWN-crm", near.slice(0, 1).map((p) => cite(x.kb, p.id)));
  return finish(x.kb, {
    id: "typed", title: text, mode,
    lines: [L("abstain", "I don't have a rule for that question yet, so I won't guess.", gap.cites.length ? gap.cites : [P(x, "playbook_rules", "OWN-crm")]), ...near.map((p) => L("note", `Closest passage: ${conversation(p) ? said(x, p) : p.text}`, [cite(x.kb, p.id)], { opps: p.opps }))],
    abstentions: [gap], claims: {},
  }, recall);
}

