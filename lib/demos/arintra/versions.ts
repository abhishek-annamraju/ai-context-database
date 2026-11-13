/**
 * Keeping the context fresh: code set, payer and hospital updates add a new version of a card with an
 * effective date; nothing is overwritten. A chart is coded with the version in force on its date of
 * service. Each update also gets an impact check: which cards it touches, which past charts stay on the
 * old version, which charts in the queue use the new one, and which other cards now need a review.
 */
import type { Card, Version } from "./pipeline";
import { iso, type RawData, type Update } from "./types";

/** The version of a card in force on a date of service (ISO). */
export function ruleFor(card: Card, dos: string): Version | null {
  const d = iso(dos);
  return [...card.versions].filter((v) => v.effective <= d).sort((a, b) => a.effective.localeCompare(b.effective)).pop() ?? null;
}

const major = (v: string) => Number(v.replace(/^v/, "").split(".")[0]);

/** Every update published: each touched card gains a version. Returns new cards; the input is untouched. */
export function applyUpdates(cards: Card[], updates: Update[]): Card[] {
  const out = cards.map((c) => ({ ...c, versions: [...c.versions] }));
  for (const u of [...updates].sort((a, b) => a.effective.localeCompare(b.effective))) {
    for (const key of u.cards) {
      const c = out.find((x) => x.key === key);
      if (!c) continue;
      const next = Math.max(...c.versions.map((v) => major(v.v))) + 1;
      c.versions.push({ v: `v${next}`, effective: u.effective, text: u.cardText[key] ?? c.versions.at(-1)!.text, why: `Update ${u.id}: ${u.title}` });
    }
  }
  return out;
}

/** Which charts a card is about, by the codes on them. */
const TOUCHES: Record<string, RegExp> = {
  "summit-25": /-25/, "meera-hf-query": /I50|HF query/, "summit-11400-dx": /^114|D22|L98/, "lcd-lesion": /^114/, "ncci-em-procedure": /-25/, "appeal-25": /-25/,
};

export function impactOf(u: Update, raw: RawData) {
  const eff = u.effective;
  const charts = [
    ...raw.claims.filter((c, i) => raw.claims.findIndex((x) => x.claim === c.claim) === i).map((c) => ({ id: c.claim, dos: iso(c.dos), codes: [...c.codes, ...c.dx] })),
    ...raw.workLog.filter((r) => r.chart).map((r) => ({ id: r.chart, dos: iso(r.dos), codes: [r.ai_code, r.final_code] })),
  ];
  const queue = raw.queue.map((q) => ({ id: q.id, dos: iso(q.dos), codes: q.codes }));
  const hit = (codes: string[]) => u.cards.some((k) => TOUCHES[k] && codes.some((c) => TOUCHES[k].test(c)));
  const past = [...new Set(charts.filter((c) => c.dos < eff && hit(c.codes)).map((c) => c.id))];
  const queued = queue.filter((c) => hit(c.codes));
  return {
    id: u.id, cards: u.cards, stale: u.stale,
    past: past.length, pastIds: past,
    oldVersion: queued.filter((c) => c.dos < eff).map((c) => c.id),
    newVersion: queued.filter((c) => c.dos >= eff).map((c) => c.id),
  };
}
export type Impact = ReturnType<typeof impactOf>;
