/**
 * What each of the 8 steps shows for Keyline Identity's forecast week, worked out from the data:
 * the "Why this step?" example next to plain RAG, the Step 2 catalog, the Step 3 source list, the
 * Step 4 facts and knowledge graph, the Step 5 fixes and the readiness score.
 */
import type { Book } from "./book";
import type { LearnedRule } from "./glossary";
import { cite, pid, type Cite, type RevenueKB } from "./kb";
import { daysBetween, isOpen } from "./rules";
import type { TrapId } from "./traps";
import type { SourceId, SourceMeta } from "./types";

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
export function catalog(kb: RevenueKB) {
  const d = kb.data;
  const territories = [...new Set(d.users.map((u) => u.territory).filter((t): t is string => !!t))];
  return {
    concepts: d.glossary.map((g) => ({ name: g.term, status: g.status, definitions: g.definitions.length, cite: cite(kb, pid("glossary", g.key)) })),
    entities: [
      { name: "Account", count: d.accounts.length, examples: d.accounts.slice(0, 3).map((a) => a.name), cite: cite(kb, pid("crm_accounts", d.accounts[0].id)) },
      { name: "Deal", count: d.opportunities.length, examples: d.opportunities.filter(isOpen).slice(0, 3).map((o) => o.name.split(":")[0]), cite: cite(kb, pid("crm_opportunities", d.opportunities[0].id)) },
      { name: "Rep", count: d.users.filter((u) => u.title === "Account Executive").length, examples: d.users.filter((u) => u.title === "Account Executive").map((u) => u.name).slice(0, 3), cite: cite(kb, pid("crm_accounts", "u-alex")) },
      { name: "Territory", count: territories.length, examples: territories.slice(0, 3), cite: cite(kb, pid("crm_accounts", "u-bri")) },
    ],
    rules: d.playbook.map((r) => ({ id: r.id, title: r.title, text: r.text, owner: r.owner, cite: cite(kb, pid("playbook_rules", r.id)) })),
    metrics: [
      { name: "New ARR", basis: "Glossary: ARR (two definitions, none approved)", cite: cite(kb, pid("glossary", "arr")) },
      { name: "Commit", basis: "Playbook PB-02: economic buyer met and paper process known", cite: cite(kb, pid("playbook_rules", "PB-02")) },
      { name: "Pipeline", basis: "Playbook PB-04 and PB-05: each deal once, in USD", cite: cite(kb, pid("playbook_rules", "PB-04")) },
      { name: "Coverage", basis: "Playbook PB-09: 3x next quarter's quota", cite: cite(kb, pid("playbook_rules", "PB-09")) },
    ],
    versions: [
      ...d.glossary.flatMap((g) => g.definitions.map((x) => ({ what: `${g.term}: ${x.team}`, version: x.status, cite: cite(kb, pid("glossary", `${g.key}:${x.id}`)) }))),
      ...d.opportunities.filter((o) => o.quote && o.quote.version > 1).map((o) => ({ what: `${o.name.split(":")[0]} quote`, version: `v${o.quote!.version}`, cite: cite(kb, pid("crm_opportunities", o.id)) })),
      { what: "Forecast calls", version: `${new Set(d.submissions.map((s) => s.week)).size} weeks`, cite: cite(kb, pid("forecast_submissions", d.submissions.at(-1)!.id)) },
    ],
  };
}

// ------------------------------------------------------------------ Step 3: sources
export function sourceRows(kb: RevenueKB, sources: SourceMeta[]) {
  return sources.map((s) => ({
    ...s, passages: kb.passages.filter((p) => p.source === s.id).length, days: daysBetween(s.updated, kb.data.asOf),
    pii: kb.pii.bySource[s.id] ?? 0, scrubbed: s.id === "email_threads" || s.id === "call_transcripts" || s.id === "slack_messages",
  }));
}

// ------------------------------------------------------------------ Step 4: facts and the knowledge graph
export interface Fact { id: string; entity: string; label: string; cite: Cite; trust: "A" | "B" | "C"; tags: string[] }

/** Facts tied to exact passages: the CRM fields that matter and what people said, per deal. */
export function facts(kb: RevenueKB, book: Book): Fact[] {
  const out: Fact[] = [];
  const focus = book.deals.filter((x) => x.crmCategory !== "Pipeline" || x.risks.length || x.opp.type === "Renewal");
  for (const x of focus) {
    const o = x.opp, id = pid("crm_opportunities", o.id);
    const field = (label: string, quote: string, tags: string[]) => out.push({ id: `${o.id}:${label}`, entity: o.id, label, cite: cite(kb, id, quote), trust: "B", tags });
    field("Close date", `Close date ${o.closeDate}.`, ["close date"]);
    field("Economic buyer", `Economic buyer: ${o.meddpicc.economicBuyer || "blank"}.`, ["commit"]);
    if (o.quote) field("Discount", `Quote v${o.quote.version}: ${o.quote.discountPct}% off`, ["discount"]);
    for (const p of kb.passages.filter((k) => k.opps.includes(o.id) && k.source !== "crm_opportunities" && k.topics.length).slice(0, 4))
      out.push({ id: `${o.id}:${p.id}`, entity: o.id, label: p.title, cite: cite(kb, p.id), trust: p.trust, tags: p.topics.map((t) => t.replace("-", " ")) });
  }
  for (const p of kb.passages.filter((k) => (k.source === "finance_billing" && k.ref.startsWith("FX-") && k.ref.endsWith("0923")) || (k.source === "glossary" && k.ref === "arr")))
    out.push({ id: `company:${p.id}`, entity: "company", label: p.title, cite: cite(kb, p.id), trust: p.trust, tags: p.topics.map((t) => t.replace("-", " ")) });
  return out;
}

export interface GraphData { nodes: { id: string; label: string; group: string; glow?: number }[]; edges: { src: string; dst: string; kind: string; strength: number }[] }
/** Reps own deals, deals sit on accounts, accounts roll up to a parent, duplicates point at the original. */
export function knowledgeGraph(kb: RevenueKB, book: Book, highlight: string[] = []): GraphData {
  const d = kb.data, open = book.deals;
  const reps = d.users.filter((u) => open.some((x) => x.opp.ownerId === u.id));
  const accs = d.accounts.filter((a) => open.some((x) => x.opp.accountId === a.id));
  const lit = new Set(highlight);
  const nodes = [
    ...reps.map((u) => ({ id: u.id, label: u.name, group: "rep" })),
    ...open.map((x) => ({ id: x.opp.id, label: x.opp.name.split(":")[0] + (x.dupOf ? " (dup)" : ""), group: "deal", glow: lit.has(x.opp.id) ? 1 : 0 })),
    ...accs.map((a) => ({ id: a.id, label: a.name, group: "account", glow: lit.has(a.id) ? 1 : 0 })),
  ];
  const edges = [
    ...open.map((x) => ({ src: x.opp.ownerId, dst: x.opp.id, kind: "applies_to", strength: 0.3 })),
    ...open.map((x) => ({ src: x.opp.id, dst: x.opp.accountId, kind: "derived_from", strength: 0.4 })),
    ...accs.filter((a) => a.parentId).map((a) => ({ src: a.id, dst: a.parentId!, kind: "branch_of", strength: 0.6 })),
    ...open.filter((x) => x.dupOf).map((x) => ({ src: x.opp.id, dst: x.dupOf!, kind: "conflicts_with", strength: 0.7 })),
  ];
  return { nodes, edges };
}

// ------------------------------------------------------------------ Step 5: fixes and readiness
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
  const fresh = sources.filter((s) => daysBetween(s.updated, kb.data.asOf) <= 30).length;
  const texts = kb.pii.texts;
  const parts = [
    { label: "Traps handled", value: found.length ? handled / found.length : 1, weight: 50, detail: `${handled} of ${found.length}` },
    { label: "Definitions approved", value: terms.filter(Boolean).length / terms.length, weight: 20, detail: `${terms.filter(Boolean).length} of ${terms.length}` },
    { label: "Sources fresh (30 days)", value: fresh / sources.length, weight: 15, detail: `${fresh} of ${sources.length}` },
    { label: "PII removed before AI", value: 1, weight: 15, detail: `${kb.pii.total} items in ${texts} texts` },
  ];
  return { score: Math.round(parts.reduce((n, p) => n + p.value * p.weight, 0)), parts };
}

export const sourceTitle = (sources: SourceMeta[], id: SourceId) => sources.find((s) => s.id === id)?.title ?? id;
