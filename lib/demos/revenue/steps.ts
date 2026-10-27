/**
 * What each of the 8 steps shows for Keyline Identity's forecast week, worked out from the data,
 * shaped like the app's own pages: the "Why this step?" example next to plain RAG, Step 2's six
 * areas, review and model map, Step 3's systems, Step 4's ten KPIs and graph explorer, and
 * Step 5's clusters, fixes and readiness score.
 */
import { CARDS, FAMILIES } from "../../model/types";
import type { Book, Deal } from "./book";
import { SOURCES } from "./data";
import type { LearnedRule } from "./glossary";
import { cite, pid, type Cite, type Passage, type RevenueKB } from "./kb";
import { answer, makeCtx } from "./offlineCompiler";
import { ABSTAIN_CASES, QUESTIONS, forPersona, type Question } from "./questions";
import type { Role } from "./roles";
import { day, daysBetween } from "./rules";
import { trapMeta, type TrapId } from "./traps";
import type { RevenueData, SourceId, SourceMeta } from "./types";

export type StepSlug = "intent" | "model" | "sources" | "context" | "messiness" | "ask" | "learn" | "launch";

/** A revenue example for each step's "Why this step?" card: what plain RAG does, what this does. */
export function whyExamples(kb: RevenueKB, book: Book, sources: SourceMeta[]): Record<StepSlug, { rag: string; here: string }> {
  const d = kb.data;
  const oldest = sources.map((s) => ({ s, days: daysBetween(s.updated, d.asOf) })).sort((a, b) => b.days - a.days)[0];
  const traps = Object.values(book.findings).filter((f) => f.found).length;
  const t8 = book.findings.T8.items.find((i) => i.entity === "RPT-OPEN");
  return {
    intent: { rag: "Searches for “ARR” and gets two definitions back, with no way to tell which one you mean.", here: "Asks which ARR you mean first, and shows that Finance has not approved one yet." },
    model: { rag: "Stores chunks of text. A deal, a rep and a territory are just words.", here: `Knows ${d.opportunities.length} deals belong to ${d.accounts.length} accounts and ${d.users.filter((u) => u.title === "Account Executive").length} reps, and that Commit has a rule behind it.` },
    sources: { rag: "Indexes every source the same way, old or new, owned or not.", here: `Shows who owns each of the ${sources.length} sources and how fresh it is. The ${oldest.s.title.toLowerCase()} is ${oldest.days} days old.` },
    context: { rag: "Finds the Orbitline call only if your words happen to match it.", here: "Has already tagged “cannot sign anything before November 15” as close-date evidence for Orbitline." },
    messiness: { rag: `Adds euros and rupees to dollars and reports ${t8 ? Number(t8.facts.reported).toLocaleString("en-US") : "the raw sum"} of pipeline.`, here: `Finds all ${traps} traps before anyone asks, with the passages that prove each one.` },
    ask: { rag: `Answers ${book.findings.T8.items.find((i) => i.entity === "RPT-Q3-COMMIT") ? Number(book.findings.T8.items.find((i) => i.entity === "RPT-Q3-COMMIT")!.facts.reported).toLocaleString("en-US") : "the CRM number"} in Commit, straight from the CRM rollup.`, here: `Answers $${Math.round(book.commit).toLocaleString("en-US")}, line by line, with a source for every line.` },
    learn: { rag: "A thumbs-down on the ARR answer changes nothing the next time someone asks.", here: "The hint becomes a rule the owner approves, and every ARR answer after that uses it." },
    launch: { rag: "Ships when search returns something.", here: "Ships when the traps are handled, definitions are approved and every line cites a source." },
  };
}

// ------------------------------------------------------------------ Step 2: the context database
/** The app's six areas (lib/model/types), in its order. */
export type Area = (typeof CARDS)[number];
export const AREAS: readonly Area[] = CARDS;
/** Sources older than this are flagged (Step 2 review, Step 3, readiness). */
export const FRESH_DAYS = 30;

/** Which area a passage fills: a definition, a document, an entity, a data field, a rule or a metric. */
export function areaOf(p: Passage): Area {
  switch (p.source) {
    case "glossary": return "concept";
    case "crm_accounts": return "entity";
    case "playbook_rules": return p.ref.startsWith("Q-") ? "metric" : "rule";
    case "crm_opportunities": return p.ref.startsWith("RPT-") ? "metric" : "field";
    case "finance_billing": return p.ref.startsWith("FX-") ? "metric" : "field";
    case "product_usage": return "metric";
    default: return "document_class";
  }
}

/** What the model review finds. Blockers stop approval; warnings need a look. */
export interface ModelFinding { level: "blocking" | "warning"; areas: Area[]; term?: string; title: string; why: string; fix: string; cite: Cite }

const firstSentence = (t: string) => t.match(/^[^.]*\./)?.[0] ?? t;
const mentions = (text: string, term: string) => new RegExp(`\\b${term}\\b`, "i").test(text);
/** A question needs a term when it says it, or exercises a trap named after it. */
const needs = (q: Question, term: string) => mentions(q.text, term) || q.traps.some((t) => mentions(trapMeta(t).name, term));

export function modelFindings(kb: RevenueKB, sources: SourceMeta[]): ModelFinding[] {
  const d = kb.data, out: ModelFinding[] = [];
  for (const g of d.glossary.filter((x) => x.status === "conflict")) {
    const used = QUESTIONS.some((q) => needs(q, g.term));
    out.push({
      level: used ? "blocking" : "warning", areas: used ? ["concept", "metric"] : ["concept"], term: g.term,
      title: `“${g.term}” has ${g.definitions.length} competing meanings`,
      why: `${g.definitions.map((x) => `${x.team}: ${firstSentence(x.text)}`).join(" ")} Until it's settled, answers that use it show both or say they don't know.`,
      fix: "Choose a meaning, or keep each team's meaning for now.",
      cite: cite(kb, pid("glossary", g.key)),
    });
  }
  for (const s of sources.filter((x) => daysBetween(x.updated, d.asOf) > FRESH_DAYS)) out.push({
    level: "warning", areas: ["document_class"], title: `The ${s.title.toLowerCase()} is ${daysBetween(s.updated, d.asOf)} days old`,
    why: `Nothing in it has changed since ${day(s.updated)}. Its rules may have moved on.`, fix: `Ask ${s.owner} to confirm it.`,
    cite: cite(kb, kb.passages.find((p) => p.source === s.id)!.id),
  });
  for (const q of d.quotas.filter((x) => x.amount === null)) out.push({
    level: "warning", areas: ["rule"], title: `No quota set for ${q.period}`, why: q.note, fix: `Answers about ${q.period} coverage say they don't know.`,
    cite: cite(kb, pid("playbook_rules", q.id)),
  });
  return out;
}

/** The asker's Step 1 questions: which sources each one uses, and the blocker that holds it back, if any. */
export function keyQuestions(persona: Role, findings: ModelFinding[], sources: SourceMeta[]) {
  return forPersona(persona).map((q) => ({
    q, uses: [...new Set(q.traps.flatMap((t) => trapMeta(t).sources))].map((id) => sourceTitle(sources, id)),
    blockedBy: findings.find((f) => f.level === "blocking" && f.term && needs(q, f.term))?.term ?? null,
  }));
}

export interface AreaCard { area: Area; count: number; examples: string[]; attention: number }

/** Distinct field names across the business records, as the CRM and finance systems store them. */
export function fieldNames(d: RevenueData) {
  const rows: object[] = [d.opportunities[0], d.opportunities[0].meddpicc, d.accounts[0], d.contracts[0], d.invoices[0], d.bookings[0], d.approvals[0], d.usage[0], d.submissions[0]];
  return [...new Set(rows.flatMap((r) => Object.keys(r)).filter((k) => k !== "id" && k !== "meddpicc"))];
}

/** The six overview cards: how many items each area holds, examples, and what needs attention. */
export function areas(kb: RevenueKB, findings: ModelFinding[]): AreaCard[] {
  const d = kb.data;
  const conflicts = d.glossary.filter((g) => g.status === "conflict");
  const docs = ["Call transcript", "Email thread", "Slack message", "Contract", "Invoice", "Forecast submission", "Playbook", "Glossary"];
  const entities = ["Account", "Deal", "Person", "Partner", "Territory", "Contract"];
  const words = (k: string) => k.replace(/([A-Z])/g, " $1").toLowerCase();
  const n: Record<Area, [number, string[]]> = {
    concept: [d.glossary.length, [...conflicts, ...d.glossary.filter((g) => g.status !== "conflict")].slice(0, 3).map((g) => g.term)],
    document_class: [docs.length, docs.slice(0, 3)],
    entity: [entities.length, entities.slice(0, 3)],
    field: [fieldNames(d).length, ["closeDate", "economicBuyer", "currency"].map(words)],
    rule: [d.playbook.length + d.matrix.length + d.quotas.length + d.owners.length, d.playbook.slice(0, 3).map((r) => r.title)],
    metric: [METRICS.length, METRICS.slice(0, 3)],
  };
  return AREAS.map((a) => ({ area: a, count: n[a][0], examples: n[a][1], attention: findings.filter((f) => f.areas.includes(a)).length }));
}
const METRICS = ["New ARR", "Commit", "Pipeline", "Coverage", "Weekly active users"];

/** The model map: how many links each account, deal and person has across all passages. */
export function modelMap(kb: RevenueKB) {
  const d = kb.data, links = new Map<string, number>();
  for (const p of kb.passages) for (const x of [...p.accounts, ...p.opps, ...p.reps]) links.set(x, (links.get(x) ?? 0) + 1);
  const name = (id: string) => d.accounts.find((a) => a.id === id)?.name ?? d.opportunities.find((o) => o.id === id)?.name ?? d.users.find((u) => u.id === id)?.name ?? id;
  const top = [...links].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([id, n]) => ({ id, label: name(id), links: n }));
  return { relationships: [...links.values()].reduce((a, b) => a + b, 0), top };
}

// ------------------------------------------------------------------ Step 3: sources
export function sourceRows(kb: RevenueKB, sources: SourceMeta[]) {
  return sources.map((s) => ({
    ...s, passages: kb.passages.filter((p) => p.source === s.id).length, days: daysBetween(s.updated, kb.data.asOf),
    pii: kb.pii.bySource[s.id] ?? 0, scrubbed: s.id === "email_threads" || s.id === "call_transcripts" || s.id === "slack_messages",
  }));
}

/** How each system is connected, as the app's Step 3 cards show it. Grouped as on that page. */
export interface SystemMeta { kind: string; tag: "API" | "JDBC" | "OAuth" | "Webhook"; connector: string; sync: string; live?: boolean; icon: string; tint: number; group: 0 | 1 }
export const SYSTEM_GROUPS = ["Databases & business systems", "Conversations & team knowledge"];
export const SYSTEM_META: Record<string, SystemMeta> = {
  CRM: { kind: "Business app", tag: "API", connector: "REST API, read-only user", sync: "every hour", icon: "building", tint: 0, group: 0 },
  ERP: { kind: "Finance system", tag: "JDBC", connector: "Read-only database role", sync: "nightly", icon: "coins", tint: 3, group: 0 },
  "Contract repository": { kind: "Document store", tag: "API", connector: "REST API", sync: "on change", icon: "file", tint: 1, group: 0 },
  "Product analytics": { kind: "Live events", tag: "Webhook", connector: "Usage events", sync: "streaming", live: true, icon: "pulse", tint: 4, group: 0 },
  "Forecasting tool": { kind: "Business app", tag: "API", connector: "REST API", sync: "every hour", icon: "chart", tint: 5, group: 0 },
  "Call recorder": { kind: "Transcripts", tag: "OAuth", connector: "Deal calls only", sync: "after each call", icon: "mic", tint: 2, group: 1 },
  Email: { kind: "Mailboxes", tag: "OAuth", connector: "Deal threads only", sync: "every 15 minutes", icon: "send", tint: 0, group: 1 },
  Slack: { kind: "Chat", tag: "OAuth", connector: "Three channels", sync: "on change", icon: "chat", tint: 1, group: 1 },
  Wiki: { kind: "Team knowledge", tag: "API", connector: "Pages API", sync: "daily", icon: "book", tint: 3, group: 1 },
};
export const systemId = (name: string) => name.toLowerCase().replace(/\W+/g, "-");

/** The sources, grouped by the system they live in. */
export function systems(kb: RevenueKB, sources: SourceMeta[]) {
  const rows = sourceRows(kb, sources);
  return [...new Set(sources.map((s) => s.system))].map((name) => {
    const r = rows.filter((x) => x.system === name);
    return {
      id: systemId(name), name, meta: SYSTEM_META[name], rows: r,
      passages: r.reduce((n, x) => n + x.passages, 0), pii: r.reduce((n, x) => n + x.pii, 0), days: Math.min(...r.map((x) => x.days)),
      stale: r.filter((x) => x.days > FRESH_DAYS),
    };
  });
}

/** What is inside a source: its records, each with the passages it became. */
export function entries(kb: RevenueKB, source: SourceId) {
  const out: { title: string; ref: string; date: string; passages: Passage[] }[] = [];
  for (const p of kb.passages.filter((x) => x.source === source)) {
    const e = out.find((x) => x.title === p.title);
    if (e) e.passages.push(p);
    else out.push({ title: p.title, ref: p.ref.split(/[@#]/)[0], date: p.date, passages: [p] });
  }
  return out;
}

/** What no source supplies: the "I don't know" cases, each with the owner who could fill it. */
export function sourceGaps(kb: RevenueKB) {
  const x = makeCtx(kb), seen = new Set<string>();
  return ABSTAIN_CASES.flatMap((q) => answer(x, q.id, "grounded").abstentions).filter((g) => !seen.has(g.missing) && seen.add(g.missing));
}

// ------------------------------------------------------------------ Step 4: what extraction produced
/** One of the app's ten extraction KPIs: a value, what it means, and a short breakdown. */
export interface Kpi { n: number; title: string; value: string; unit?: string; meaning: string; rows: [string, string][]; tint: number }

const STRUCTURED: SourceId[] = ["crm_opportunities", "crm_accounts", "finance_billing", "product_usage", "forecast_submissions"];
const fmt = (n: number) => n.toLocaleString("en-US");

export function extractKpis(kb: RevenueKB, book: Book, sources: SourceMeta[], persona: Role): Kpi[] {
  const d = kb.data, ps = kb.passages, total = ps.length;
  const sys = systems(kb, sources).sort((a, b) => b.passages - a.passages);
  const byArea = AREAS.map((a) => [FAMILIES[a].label, ps.filter((p) => areaOf(p) === a).length] as const).sort((a, b) => b[1] - a[1]);
  const rows = d.opportunities.length + d.rollups.length + d.accounts.length + d.users.length + d.invoices.length + d.bookings.length + d.approvals.length + d.fx.length + d.usage.length + d.submissions.length;
  const link = (k: "accounts" | "opps" | "reps") => ps.reduce((n, p) => n + p[k].length, 0);
  const grade = (g: string) => ps.filter((p) => p.trust === g).length;
  const traced = ps.filter((p) => p.source && p.ref && p.date).length;
  const qs = forPersona(persona), supported = qs.filter((q) => q.traps.every((t) => book.findings[t].found));
  return [
    { n: 1, title: "Sources processed", value: fmt(sources.length), unit: "sources", meaning: "Read and tagged, by system.", rows: sys.slice(0, 3).map((s) => [s.name, fmt(s.passages)]), tint: 1 },
    { n: 2, title: "Structured data extracted", value: fmt(STRUCTURED.length), unit: "tables", meaning: "Records read as rows and columns.", rows: [["Rows recovered", fmt(rows)], ["Columns recovered", fmt(fieldNames(d).length)]], tint: 3 },
    { n: 3, title: "Knowledge fragments", value: fmt(total), meaning: "Small typed pieces of meaning, each with a source.", rows: byArea.slice(0, 3).map(([l, n]) => [l, fmt(n)]), tint: 0 },
    { n: 4, title: "Entities identified", value: fmt(d.accounts.length + d.opportunities.length + d.users.length + d.partners.length + d.contracts.length), unit: "unique IDs", meaning: "Accounts, deals, people, partners and contracts.", rows: [["Accounts", fmt(d.accounts.length)], ["Deals", fmt(d.opportunities.length)], ["People", fmt(d.users.length)]], tint: 3 },
    { n: 5, title: "Relationships established", value: fmt(link("accounts") + link("opps") + link("reps")), meaning: "Links from each fragment to the accounts, deals and people in it.", rows: [["To accounts", fmt(link("accounts"))], ["To deals", fmt(link("opps"))], ["To people", fmt(link("reps"))]], tint: 2 },
    { n: 6, title: "Source traceability", value: `${Math.round((100 * traced) / total)}%`, unit: "linked to a source", meaning: "Every answer can cite where it came from.", rows: [["Source, record and date", `${fmt(traced)} of ${fmt(total)}`]], tint: 1 },
    { n: 7, title: "Trust graded", value: `${Math.round((100 * (grade("A") + grade("B"))) / total)}%`, unit: "grade A or B", meaning: "How far each fragment can be trusted.", rows: [["A: system of record", fmt(grade("A"))], ["B: CRM or conversation", fmt(grade("B"))], ["C: chat or unapproved", fmt(grade("C"))]], tint: 3 },
    { n: 8, title: "Rules & metrics discovered", value: fmt(d.playbook.length + d.matrix.length + d.quotas.length + d.glossary.reduce((n, g) => n + g.definitions.length, 0)), meaning: "Playbook rules, approval steps, quotas and definitions.", rows: [["Rules", fmt(d.playbook.length)], ["Approval steps", fmt(d.matrix.length)], ["Definitions", fmt(d.glossary.reduce((n, g) => n + g.definitions.length, 0))]], tint: 4 },
    { n: 9, title: "PII removed", value: fmt(kb.pii.total), unit: "details", meaning: "Taken out of emails, calls and Slack before any AI call.", rows: Object.entries(kb.pii.byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k === "handle" ? "chat handle" : k, fmt(n)]), tint: 5 },
    { n: 10, title: "Business question coverage", value: `${supported.length} of ${qs.length}`, unit: "questions", meaning: "Your Step 1 questions the extracted knowledge supports.", rows: [], tint: 0 },
  ];
}

/** What kind of fragment a passage is, as the app tags it. */
export const kindOf = (p: Passage) => p.source === "playbook_rules" ? "rule" : p.source === "glossary" ? "definition" : p.source === "product_usage" || p.source === "finance_billing" ? "value" : "fact";

/** The deal a graph search lands on: the one entered most often, so its duplicates show. */
export function graphSearch(book: Book, term: string) {
  const t = term.trim().toLowerCase();
  const hits = book.deals.filter((x) => !x.dupOf && (x.opp.name.toLowerCase().includes(t) || x.account.name.toLowerCase().includes(t)));
  const dups = (id: string) => book.deals.filter((x) => x.dupOf === id).length;
  return t ? [...hits].sort((a, b) => dups(b.opp.id) - dups(a.opp.id))[0] ?? null : null;
}

export interface GraphNode { id: string; label: string; kind: "deal" | "account" | "person" | "passage"; cite: Cite }
export interface GraphEdge { kind: "conflicts with" | "belongs to" | "owned by" | "mentioned in"; node: GraphNode }

const SAID_IN: Partial<Record<SourceId, string>> = { call_transcripts: "Call", email_threads: "Email", slack_messages: "Slack", contracts: "Contract", forecast_submissions: "Forecast" };
/** One deal and what it connects to: its duplicates, account, owner and the conversations that mention it. */
export function explore(kb: RevenueKB, book: Book, oppId: string) {
  const x = book.deals.find((y) => y.opp.id === oppId)!, crm = pid("crm_opportunities", oppId);
  const deal = (o: Deal): GraphNode => ({ id: o.opp.id, label: o.opp.name, kind: "deal", cite: cite(kb, pid("crm_opportunities", o.opp.id)) });
  const said = Object.values(book.findings).flatMap((f) => f.items).filter((i) => i.cites.some((c) => c.passage === crm)).flatMap((i) => i.cites);
  const talk = [...said, ...kb.passages.filter((p) => p.opps.includes(oppId)).map((p) => cite(kb, p.id))].filter((c) => !c.source.startsWith("crm_"));
  const seen = new Set<string>();
  const edges: GraphEdge[] = [
    ...book.deals.filter((y) => y.dupOf === oppId).map((y) => ({ kind: "conflicts with" as const, node: deal(y) })),
    { kind: "belongs to", node: { id: x.account.id, label: x.account.name, kind: "account", cite: cite(kb, pid("crm_accounts", x.account.id)) } },
    { kind: "owned by", node: { id: x.owner.id, label: x.owner.name, kind: "person", cite: cite(kb, pid("crm_accounts", x.owner.id)) } },
    ...talk.filter((c) => !seen.has(c.passage) && seen.add(c.passage)).slice(0, 2).map((c) => ({ kind: "mentioned in" as const, node: { id: c.passage, label: `${SAID_IN[c.source] ?? "Note"}: ${kb.byId.get(c.passage)!.title}`, kind: "passage" as const, cite: c } })),
  ];
  return { center: { ...deal(x), trust: kb.byId.get(crm)!.trust, owner: SOURCES.find((s) => s.id === "crm_opportunities")!.owner }, edges };
}

// ------------------------------------------------------------------ Step 5: clusters, fixes and readiness
export type Severity = "high" | "medium";
/** How badly each trap would mislead an answer if nobody caught it. */
export const SEVERITY: Record<TrapId, Severity> = { T1: "high", T2: "high", T3: "high", T4: "high", T5: "medium", T6: "medium", T7: "high", T8: "high", T9: "medium", T10: "medium" };
/** The traps grouped by kind of problem, as the app's Step 5 clusters issues. */
export const CLUSTERS: { id: string; label: string; what: string; traps: TrapId[]; tint: number }[] = [
  { id: "identity", label: "Identity & duplicates", what: "The same deal entered more than once.", traps: ["T4"], tint: 0 },
  { id: "units", label: "Units & currencies", what: "Amounts in the wrong currency or contract year.", traps: ["T8", "T10"], tint: 2 },
  { id: "stale", label: "Stale & drifting values", what: "Fields that no longer match what happened.", traps: ["T6", "T7"], tint: 1 },
  { id: "meanings", label: "Conflicting meanings", what: "One word, two definitions.", traps: ["T5"], tint: 5 },
  { id: "disagree", label: "Sources that disagree", what: "CRM says one thing, people say another.", traps: ["T1", "T9"], tint: 4 },
  { id: "rules", label: "Broken rules", what: "Deals that break the playbook.", traps: ["T2", "T3"], tint: 3 },
];
export const clusterOf = (id: TrapId) => CLUSTERS.find((c) => c.traps.includes(id))!;

/** The numbers above the clusters: how bad, how wide, and how much evidence. */
export function healthStats(kb: RevenueKB, book: Book) {
  const found = Object.values(book.findings).filter((f) => f.found);
  const cites = found.flatMap((f) => f.items.flatMap((i) => i.cites));
  const deals = new Set(cites.flatMap((c) => kb.byId.get(c.passage)?.opps ?? []).concat(found.flatMap((f) => f.items.map((i) => i.entity)).filter((e) => e.startsWith("OPP-"))));
  return { found: found.length, high: found.filter((f) => SEVERITY[f.id] === "high").length, deals: deals.size, sources: new Set(cites.map((c) => c.source)).size, passages: new Set(cites.map((c) => c.passage)).size };
}

/** The biggest duplicate group: which deal, and how many times it was entered. */
export function biggestDuplicate(book: Book) {
  const top = book.deals.filter((x) => !x.dupOf).map((x) => ({ x, n: 1 + book.deals.filter((y) => y.dupOf === x.opp.id).length })).sort((a, b) => b.n - a.n)[0];
  return { id: top.x.opp.id, name: top.x.opp.name.split(":")[0], times: top.n };
}

/** Ways to handle each trap by hand. The first is what the playbook says. */
export const FIXES: Record<TrapId, string[]> = {
  T1: ["Move Orbitline to 15 Nov 2025 (Q4)", "Keep 30 Sep and ask Alex for a signed date"],
  T2: ["Ask the CFO to approve 32%", "Go back to the approved 15%"],
  T3: ["Move Alder & Pike to Best case", "Book a call with their CFO first"],
  T4: ["Merge OPP-106 and OPP-107 into OPP-105", "Keep the partner record for credit only, at $0"],
  T5: ["Show both numbers until Finance approves one", "Ask Lea Moreau to approve a definition"],
  T6: ["Mark Meridian at risk and find a new champion", "Ask Cam to update the next step today"],
  T7: ["Flag Juniper's renewal as at risk", "Ask CS for a usage review before the renewal"],
  T8: ["Convert at the 23 Sep rates before adding", "Report each currency on its own"],
  T9: ["Use what CRM supports and ask Mo for a reason", "Send the forecast back to Alex"],
  T10: ["Use EUR 240,000 for this year's ARR", "Ask Bri to enter the ramp in CRM"],
};
export type Resolution = { how: "ai" | "manual"; choice: string };

export function readiness(kb: RevenueKB, book: Book, resolved: Partial<Record<TrapId, Resolution>>, rules: LearnedRule[], sources: SourceMeta[]) {
  const found = Object.values(book.findings).filter((f) => f.found).map((f) => f.id);
  const handled = found.filter((id) => resolved[id]).length;
  const terms = kb.data.glossary.map((g) => g.status === "approved" || (g.key === "arr" && rules.some((r) => r.key === "arr")));
  const fresh = sources.filter((s) => daysBetween(s.updated, kb.data.asOf) <= FRESH_DAYS).length;
  const texts = kb.pii.texts;
  const parts = [
    { label: "Traps handled", value: found.length ? handled / found.length : 1, weight: 50, detail: `${handled} of ${found.length}` },
    { label: "Definitions approved", value: terms.filter(Boolean).length / terms.length, weight: 20, detail: `${terms.filter(Boolean).length} of ${terms.length}` },
    { label: `Sources fresh (${FRESH_DAYS} days)`, value: fresh / sources.length, weight: 15, detail: `${fresh} of ${sources.length}` },
    { label: "PII removed before AI", value: 1, weight: 15, detail: `${kb.pii.total} items in ${texts} texts` },
  ];
  return { score: Math.round(parts.reduce((n, p) => n + p.value * p.weight, 0)), parts };
}

export const sourceTitle = (sources: SourceMeta[], id: SourceId) => sources.find((s) => s.id === id)?.title ?? id;
