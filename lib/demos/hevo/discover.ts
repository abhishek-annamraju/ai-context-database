/**
 * Step 1: discovery. Who asks what, what decision it drives, what data it needs, and how much it
 * matters. Gaps fall out of the same files: topics nobody owns, terms with two definitions, and data a
 * question needs that no connector brings in.
 */
import type { RawData } from "./types";

export function discover(raw: RawData) {
  const people = new Map(raw.company.people.map((p) => [p.id, p]));
  const src = raw.owners.sourceNames;
  // Priority: how often it's asked, weighted by impact (square root of frequency, so per-ticket
  // questions don't crowd out the rarer, costlier ones).
  const bank = raw.roles.flatMap((r) => r.questions.map((q) => ({ ...q, role: r.role, level: r.level, person: r.person, score: Math.round(Math.sqrt(q.perMonth) * q.impact * q.impact) })));
  const top = [...bank].sort((a, b) => b.score - a.score || b.impact - a.impact || a.id.localeCompare(b.id)).slice(0, 10);
  const decisionMap = bank.map((q) => ({ id: q.id, role: q.role, q: q.q, decision: q.decision, data: q.needs.map((n) => src[n] ?? n) }));

  const gaps: { id: string; title: string; detail: string; kind: "owner" | "definition" | "source" }[] = [];
  const unowned = [...new Set(bank.map((q) => q.topic))].filter((t) => !raw.owners.topics[t]);
  for (const t of unowned) {
    const askers = [...new Set(bank.filter((q) => q.topic === t).map((q) => q.role))];
    gaps.push({ id: `owner-${t}`, kind: "owner", title: `No one owns ${raw.owners.topicNames[t]?.toLowerCase() ?? t}`, detail: `${askers.length} roles ask about it (${askers.join(", ")}), but no team is accountable. This week's India card declines had no owner until Monday.` });
  }
  const terms = new Map<string, typeof raw.glossary>();
  for (const g of raw.glossary) terms.set(g.term, [...(terms.get(g.term) ?? []), g]);
  for (const [term, defs] of terms) if (defs.length > 1)
    gaps.push({ id: `def-${term}`, kind: "definition", title: `${term} has ${defs.length} different definitions`, detail: defs.map((d) => `${d.team}: ${d.definition}`).join(" ") });
  const missing = bank.filter((q) => q.needs.some((n) => !raw.owners.connected.includes(n)));
  for (const q of missing) {
    const n = q.needs.find((x) => !raw.owners.connected.includes(x))!;
    gaps.push({ id: `src-${q.id}`, kind: "source", title: `${q.role} asks “${q.q}” but no ${src[n]?.toLowerCase() ?? n} is connected`, detail: `The answer needs ${src[n] ?? n}. Without it, the answer can only guess.` });
  }

  const roles = raw.roles.map((r) => ({ ...r, name: people.get(r.person)?.name ?? r.role, count: r.questions.length }));
  return { roles, bank, top, decisionMap, gaps, total: bank.length };
}
export type Discovery = ReturnType<typeof discover>;
