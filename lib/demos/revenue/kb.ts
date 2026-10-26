/**
 * The revenue context database: every record from the 11 sources as a passage with a source id,
 * a date and a trust grade, ready to be cited. Emails, call transcripts and Slack messages go
 * through the app's PII scrubber first, so nothing downstream (answers, citations, an optional AI
 * call) ever sees an email address, a phone number or a handle. The passages also become engine
 * fragments, so questions light them up through the app's retrieval engine.
 */
import { scrub } from "../../privacy/scrub";
import { memoryOf, recallFacts, type Recall, type StoreFact } from "../factStore";
import type { Memory } from "../../engine/store";
import type { LearnedRule } from "./glossary";
import type { RevenueData, SourceId } from "./types";

export interface Passage {
  /** `source:ref`. */
  id: string;
  source: SourceId;
  ref: string;
  title: string;
  text: string;
  date: string;
  trust: "A" | "B" | "C";
  accounts: string[];
  opps: string[];
  reps: string[];
  topics: string[];
}

/** A citation: which source, which record, the exact words and the date. */
export interface Cite { source: SourceId; ref: string; quote: string; date: string; passage: string }

export interface Pii { total: number; byKind: Record<string, number>; bySource: Partial<Record<SourceId, number>>; texts: number }

export interface RevenueKB {
  data: RevenueData;
  passages: Passage[];
  byId: Map<string, Passage>;
  memory: Memory;
  pii: Pii;
}

const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const pid = (source: SourceId, ref: string) => `${source}:${ref}`;

/** Short names a question might use for each account. */
export const ACCOUNT_WORDS: Record<string, string[]> = {
  "acc-orbitline": ["orbitline"], "acc-meridian": ["meridian"], "acc-tessaro": ["tessaro"], "acc-sundara": ["sundara"],
  "acc-bluefin": ["bluefin"], "acc-alder": ["alder", "alder & pike", "alder and pike"], "acc-halcyon": ["halcyon"],
  "acc-halcyon-online": ["halcyon online", "halcyon"], "acc-juniper": ["juniper"], "acc-cedarline": ["cedarline"],
  "acc-nimbus": ["nimbus"], "acc-lumen": ["lumen", "lumen grid"],
};

const TOPICS: [string, RegExp][] = [
  ["discount", /discount|% off|approv|matrix|quote/i],
  ["arr", /\barr\b|recurring|services|one-time|bookings/i],
  ["commit", /commit|best case|forecast|economic buyer|paper process/i],
  ["close-date", /close|sign|procurement|legal|november|q4|september/i],
  ["currency", /\beur\b|\binr\b|rupee|euro|currency|convert|fx\b|1 (eur|usd)/i],
  ["duplicate", /halcyon online|registered|registration|same rollout|group compan|part of the group/i],
  ["usage", /active users|usage|logins?|log in|health/i],
  ["renewal", /renew/i],
  ["ramp", /ramp|year one|year 1|3-year|three years/i],
  ["stale", /left|no longer exists|no reply|next step|stale/i],
  ["coverage", /coverage|quota|pipeline/i],
  ["competitor", /competitor/i],
];
const topicsOf = (text: string) => TOPICS.filter(([, re]) => re.test(text)).map(([t]) => t);

export function buildRevenueKB(data: RevenueData): RevenueKB {
  const passages: Passage[] = [];
  const pii: Pii = { total: 0, byKind: {}, bySource: {}, texts: 0 };
  const clean = (source: SourceId, text: string) => {
    const r = scrub(text);
    pii.texts++;
    for (const [k, n] of Object.entries(r.redactions)) {
      pii.total += n;
      pii.byKind[k] = (pii.byKind[k] ?? 0) + n;
      pii.bySource[source] = (pii.bySource[source] ?? 0) + n;
    }
    return r.text;
  };
  const accountName = (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? "";
  const userName = (id: string) => data.users.find((u) => u.id === id)?.name ?? id;
  const oppOf = (id: string | null) => data.opportunities.find((o) => o.id === id);
  const add = (p: Omit<Passage, "id" | "topics"> & { topics?: string[] }) =>
    passages.push({ ...p, id: pid(p.source, p.ref), topics: p.topics ?? topicsOf(`${p.title} ${p.text}`) });

  // CRM opportunities: one passage per record, one per field change.
  for (const o of data.opportunities) {
    const m = o.meddpicc;
    const parts = [
      `${o.id} ${o.name}.`, `Owner ${userName(o.ownerId)}.`, `${o.type}, stage ${o.stage}.`,
      `Amount ${o.currency} ${money(o.amount)}${o.services ? `, including services ${money(o.services)}` : ""}${o.oneTime ? `, including one-time fees ${money(o.oneTime)}` : ""}.`,
      `Close date ${o.closeDate}.`,
      `Economic buyer: ${m.economicBuyer || "blank"}.`, `Champion: ${m.champion || "blank"}.`, `Paper process: ${m.paperProcess || "blank"}.`,
      o.quote ? `Quote v${o.quote.version}: ${o.quote.discountPct}% off list ${o.currency} ${money(o.quote.listPrice)} (${o.quote.date}).` : "",
      `Next step: ${o.nextStep || "none"} (updated ${o.nextStepUpdated}).`,
      o.partnerId ? `Partner: ${data.partners.find((p) => p.id === o.partnerId)?.name}.` : "",
    ].filter(Boolean);
    add({ source: "crm_opportunities", ref: o.id, title: o.name, text: parts.join(" "), date: o.lastUpdated, trust: "B", accounts: [o.accountId], opps: [o.id], reps: [o.ownerId] });
    o.history.forEach((h, k) => add({
      source: "crm_opportunities", ref: `${o.id}#change-${k + 1}`, title: `${o.name}: ${h.field.toLowerCase()} change`,
      text: h.field === "Created" ? `${o.id} created on ${h.date} in stage ${h.to}.` : `${o.id} ${h.field.toLowerCase()} changed from ${h.from} to ${h.to} on ${h.date}.`,
      date: h.date, trust: "B", accounts: [o.accountId], opps: [o.id], reps: [o.ownerId],
    }));
  }
  for (const r of data.rollups) add({
    source: "crm_opportunities", ref: r.id, title: r.name, text: `${r.name} in ${r.currency}: ${money(r.total)}, adding the amounts of ${r.oppIds.join(", ")}.`,
    date: r.asOf, trust: "B", accounts: [], opps: r.oppIds, reps: [],
  });

  // CRM accounts and people.
  for (const a of data.accounts) add({
    source: "crm_accounts", ref: a.id, title: a.name,
    text: `${a.name} (${a.region}, billed in ${a.currency}). ${a.parentId ? `Part of ${accountName(a.parentId)}. ` : ""}${a.customer ? `Customer. CS health ${a.csHealth} (updated ${a.csHealthUpdated}). Renewal ${a.renewalDate}.` : "Prospect, not yet a customer."} Owner ${userName(a.ownerId)}.`,
    date: a.csHealthUpdated ?? "2025-09-23", trust: "B", accounts: [a.id], opps: [], reps: [a.ownerId],
  });
  for (const u of data.users) add({
    source: "crm_accounts", ref: u.id, title: u.name, text: `${u.name}: ${u.title}, ${u.team}${u.territory ? `, ${u.territory}` : ""}.${u.managerId ? ` Reports to ${userName(u.managerId)}.` : ""}`,
    date: "2025-09-23", trust: "B", accounts: [], opps: [], reps: [u.id], topics: [],
  });

  // Calls: one passage per line, scrubbed.
  for (const c of data.calls) {
    const opp = oppOf(c.oppId);
    for (const l of c.lines) add({
      source: "call_transcripts", ref: `${c.id}@${l.t}`, title: c.title, text: `${l.speaker}: ${clean("call_transcripts", l.text)}`,
      date: c.date, trust: "B", accounts: [c.accountId], opps: c.oppId ? [c.oppId] : [], reps: opp ? [opp.ownerId] : [],
    });
  }
  // Emails: one passage per message, scrubbed (addresses too).
  for (const e of data.emails) {
    const opp = oppOf(e.oppId);
    for (const m of e.messages) {
      const from = clean("email_threads", m.from), to = clean("email_threads", m.to);
      add({
        source: "email_threads", ref: m.id, title: e.subject, text: clean("email_threads", m.body),
        date: m.date, trust: "B", accounts: e.accountId ? [e.accountId] : [], opps: e.oppId ? [e.oppId] : [], reps: opp ? [opp.ownerId] : [],
        topics: topicsOf(`${e.subject} ${m.body} ${from} ${to}`),
      });
    }
  }
  // Slack: scrubbed.
  for (const m of data.slack) {
    const text = clean("slack_messages", m.text);
    const accounts = Object.entries(ACCOUNT_WORDS).filter(([id, ws]) => ws.some((w) => text.toLowerCase().includes(w)) && !(id === "acc-halcyon-online" && !/halcyon online/i.test(text))).map(([id]) => id);
    add({
      source: "slack_messages", ref: m.id, title: `${m.author} in ${m.channel}`, text: `${m.author} in ${m.channel}: ${text}`,
      date: m.date.slice(0, 10), trust: "C", accounts, opps: [], reps: data.users.filter((u) => text.includes(u.name.split(" ")[0])).map((u) => u.id),
    });
  }

  // Finance.
  for (const i of data.invoices) add({
    source: "finance_billing", ref: i.id, title: `Invoice ${i.id}`, text: `Invoice ${i.id} to ${accountName(i.accountId)}, ${i.date}: ${i.currency} ${money(i.amount)}, ${i.status}. ${i.description}.`,
    date: i.date, trust: "A", accounts: [i.accountId], opps: [], reps: [],
  });
  for (const b of data.bookings) {
    const o = oppOf(b.oppId)!;
    add({
      source: "finance_billing", ref: `BK-${b.oppId}`, title: `Bookings ledger: ${o.name}`,
      text: `Bookings ledger: ${b.oppId} ${o.name}, closed ${b.closeDate}. Subscription ${money(b.subscription)}, services ${money(b.services)}, one-time ${money(b.oneTime)} (${b.currency}).`,
      date: b.closeDate, trust: "A", accounts: [b.accountId], opps: [b.oppId], reps: [o.ownerId], topics: ["arr"],
    });
  }
  for (const a of data.approvals) {
    const o = oppOf(a.oppId)!;
    add({
      source: "finance_billing", ref: a.id, title: `Discount approval: ${o.name}`,
      text: `${a.oppId}: ${a.approvedPct}% discount approved by ${a.approver} (${a.approverRole}) on ${a.date}. ${a.note}`,
      date: a.date, trust: "A", accounts: [o.accountId], opps: [a.oppId], reps: [o.ownerId], topics: ["discount"],
    });
  }
  for (const f of data.fx) add({
    source: "finance_billing", ref: f.id, title: `FX rate ${f.base}/${f.quote}`, text: `1 ${f.base} = ${f.rate} ${f.quote}, as of ${f.asOf}.`,
    date: f.asOf, trust: "A", accounts: [], opps: [], reps: [], topics: ["currency"],
  });

  // Contracts.
  for (const c of data.contracts) add({
    source: "contracts", ref: c.id, title: c.title,
    text: `${c.title}. ${c.termMonths} months from ${c.start}, ${c.currency} ${money(c.annualValue)} a year at full value.${c.ramp ? ` Ramp: ${c.ramp.map((r) => `year ${r.year} ${c.currency} ${money(r.amount)}`).join(", ")}.` : ""} Renewal ${c.renewalDate}. ${c.status === "signed" ? `Signed ${c.signedDate}.` : "Not signed yet."} ${c.note}`,
    date: c.signedDate ?? c.start, trust: "A", accounts: c.covers, opps: c.oppId ? [c.oppId] : [], reps: [], topics: [...(c.ramp ? ["ramp"] : []), "renewal"],
  });

  // Product usage: one passage per account, the 12 weeks in order.
  for (const a of data.accounts) {
    const rows = data.usage.filter((u) => u.accountId === a.id).sort((x, y) => x.week.localeCompare(y.week));
    if (!rows.length) continue;
    add({
      source: "product_usage", ref: `wau:${a.id}`, title: `${a.name}: weekly active users`,
      text: `${a.name} weekly active users from the week of ${rows[0].week}: ${rows.map((r) => r.wau).join(", ")}. Last week with data: ${rows.at(-1)!.week}.`,
      date: rows.at(-1)!.week, trust: "A", accounts: [a.id], opps: [], reps: [], topics: ["usage"],
    });
  }

  // Forecast submissions.
  for (const s of data.submissions) add({
    source: "forecast_submissions", ref: s.id, title: `Forecast: ${userName(s.submitterId)}${s.role === "manager" ? ` for ${userName(s.forRepId)}` : ""}, week of ${s.week}`,
    text: `${userName(s.submitterId)} (${s.role}${s.role === "manager" ? ` for ${userName(s.forRepId)}` : ""}), week of ${s.week}: Commit ${money(s.commit)}, Best case ${money(s.bestCase)}, Pipeline ${money(s.pipeline)}. Note: ${s.note || "none"}.`,
    date: s.week, trust: "B", accounts: [], opps: [], reps: [s.forRepId], topics: ["commit"],
  });

  // Playbook, approval matrix, quotas, data owners.
  for (const r of data.playbook) add({ source: "playbook_rules", ref: r.id, title: r.title, text: `${r.title}: ${r.text}`, date: r.updated, trust: "A", accounts: [], opps: [], reps: [] });
  for (const m of data.matrix) add({ source: "playbook_rules", ref: m.id, title: "Approval matrix", text: `Approval matrix: discounts up to ${m.upToPct}% need the ${m.approverRole} (${m.approver}).`, date: "2025-07-01", trust: "A", accounts: [], opps: [], reps: [], topics: ["discount"] });
  for (const q of data.quotas) add({ source: "playbook_rules", ref: q.id, title: `Quota ${q.period}`, text: `Quota ${q.period} (${q.scope}): ${q.amount === null ? "not set" : `USD ${money(q.amount)}`}. ${q.note}`, date: "2025-07-01", trust: "A", accounts: [], opps: [], reps: [], topics: ["coverage"] });
  for (const o of data.owners) add({ source: "playbook_rules", ref: o.id, title: `Owner: ${o.topic}`, text: `${o.topic} is owned by ${o.owner} (${o.team}).`, date: "2025-07-01", trust: "A", accounts: [], opps: [], reps: [], topics: [] });

  // Glossary: one passage per definition, plus the term's status.
  for (const g of data.glossary) {
    add({ source: "glossary", ref: g.key, title: `Glossary: ${g.term}`, text: `${g.term}: ${g.status === "conflict" ? "two definitions are in use and none is approved yet" : "approved definition in place"} (updated ${g.updated}).`, date: g.updated, trust: g.status === "conflict" ? "C" : "A", accounts: [], opps: [], reps: [], topics: [g.key === "arr" ? "arr" : g.key] });
    for (const d of g.definitions) add({ source: "glossary", ref: `${g.key}:${d.id}`, title: `${g.term} (${d.team})`, text: `${g.term} (${d.team}, ${d.owner}, ${d.status}): ${d.text}`, date: g.updated, trust: d.status === "approved" ? "A" : "C", accounts: [], opps: [], reps: [], topics: [g.key === "arr" ? "arr" : g.key] });
  }

  const memory = memoryOf(passages.map(storeFact(data)));
  return { data, passages, byId: new Map(passages.map((p) => [p.id, p])), memory, pii };
}

/** How a passage enters the engine: its words, its account and deal groups, and policy always in mind. */
const storeFact = (data: RevenueData) => (p: Passage): StoreFact => {
  const triggers = new Set<string>(p.topics.map((t) => t.replace("-", " ")));
  for (const a of p.accounts) for (const w of ACCOUNT_WORDS[a] ?? []) triggers.add(w);
  for (const r of p.reps) { const u = data.users.find((x) => x.id === r); if (u) triggers.add(u.name.split(" ")[0].toLowerCase()); }
  return {
    id: p.id, title: p.title, text: p.text,
    type: p.source === "playbook_rules" ? "rule" : p.source === "glossary" ? "definition" : p.source === "product_usage" || p.source === "finance_billing" ? "value_set" : "tribal_fact",
    section: p.source, subject: p.accounts[0] ?? "company", scope: p.accounts[0] ?? null, triggers: [...triggers],
    groups: [...p.accounts.map((a) => `acc:${a}`), ...p.opps.slice(0, 4).map((o) => `opp:${o}`)],
    source: p.source, span: null, trust: p.trust, alwaysOn: p.source === "playbook_rules" || p.source === "glossary", owner: "Revenue",
  };
};

/** The passages a question lights up, through the app's retrieval engine. */
export function recallPassages(kb: RevenueKB, question: string): Recall {
  return recallFacts(kb.memory, question, [...new Set(question.toUpperCase().match(/\bOPP-\d{3}\b/g) ?? [])], 60);
}

/** A citation for a passage. `quote` must be words from the passage; without it the passage's start is used. */
export function cite(kb: RevenueKB, id: string, quote?: string): Cite {
  const p = kb.byId.get(id);
  if (!p) throw new Error(`No passage ${id}`);
  const q = quote ?? (p.text.length > 160 ? `${p.text.slice(0, 157).replace(/\s+\S*$/, "")}…` : p.text);
  if (quote && !p.text.includes(quote)) throw new Error(`Quote not in ${id}: "${quote}"`);
  return { source: p.source, ref: p.ref, quote: q, date: p.date, passage: p.id };
}

/** The knowledge base plus the rules people approved in Step 7, each as a passage answers can cite. */
export function withRules(kb: RevenueKB, rules: LearnedRule[]): RevenueKB {
  if (!rules.length) return kb;
  const extra: Passage[] = rules.map((r) => ({
    id: pid("glossary", `rule:${r.id}`), source: "glossary", ref: `rule:${r.id}`, title: `Approved rule: ${r.text}`,
    text: `Approved rule: ${r.text} Approved by ${r.approvedBy} on ${r.date}, from feedback on “${r.from}”.`,
    date: r.date, trust: "A", accounts: [], opps: [], reps: [], topics: [r.key],
  }));
  const passages = [...kb.passages, ...extra];
  return { ...kb, passages, byId: new Map(passages.map((p) => [p.id, p])) };
}
