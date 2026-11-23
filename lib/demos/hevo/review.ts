/**
 * Step 8: the golden set. Every question from Step 1's hero roles is run through the same engine and
 * checked: answered, grounded (every evidence id exists), fresh (the trust badge matches pipeline health
 * at that moment), correct (the expected account, cause or count) and permitted (the right people are
 * refused). Results are counts, never a single headline score.
 */
import { ask, type Card, type Ctx } from "./answer";

export interface Result { id: string; asker: string; question: string; card: Card; checks: { name: string; ok: boolean }[]; pass: boolean }

export function review(ctx: Ctx, asOf: string) {
  const { raw } = ctx;
  const known = new Set<string>([
    ...raw.charges.map((c) => c.id), ...raw.tickets.map((t) => `#${t.id}`), ...raw.calls.map((c) => c.id), ...raw.flags.map((f) => f.id),
    ...raw.log.map((l) => l.id), ...raw.lineage.nodes.map((n) => n.id), ...raw.sfAccounts.map((a) => a.Id),
  ]);
  const results: Result[] = raw.golden.map((g) => {
    const card = ask(ctx, g.asker, g.question, g.intent, g.params, asOf);
    const e = g.expect, f = card.facts;
    const checks: { name: string; ok: boolean }[] = [];
    if (e.answered !== undefined) checks.push({ name: "Answered", ok: card.answered === e.answered });
    if (e.allowed !== undefined) checks.push({ name: "Permissions", ok: card.allowed === e.allowed });
    else checks.push({ name: "Permissions", ok: card.allowed });
    checks.push({ name: "Grounded", ok: card.evidence.every((x) => known.has(x.ref)) });
    if (e.ready !== undefined) checks.push({ name: "Fresh", ok: f.ready === e.ready });
    for (const k of ["top", "cause", "affected", "count", "scope", "downstream"]) if (e[k] !== undefined) checks.push({ name: "Correct", ok: f[k] === e[k] });
    return { id: g.id, asker: g.asker, question: g.question, card, checks, pass: checks.every((c) => c.ok) };
  });
  const byAsker = new Map<string, { pass: number; fail: number }>();
  for (const r of results) { const k = r.asker.startsWith("agent:") ? "agent" : r.asker; const v = byAsker.get(k) ?? { pass: 0, fail: 0 }; v[r.pass ? "pass" : "fail"]++; byAsker.set(k, v); }
  return { results, pass: results.filter((r) => r.pass).length, fail: results.filter((r) => !r.pass).length, byAsker: [...byAsker].map(([asker, v]) => ({ asker, ...v })) };
}
export type Review = ReturnType<typeof review>;
