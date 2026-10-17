/**
 * Step 9 - two strengths and four tiers.
 *   established: grows with verified, correct use and human approval
 *   fresh:       jumps when used, fades over time
 * Separate up/down thresholds (hysteresis) keep fragments from bouncing between tiers.
 */
import type { Fragment, Tier } from "./types";

export const UP = 0.6;
export const DOWN = 0.4;
export const HALF_LIFE_DAYS = 14;
export const FRONT_OF_MIND_BUDGET = 8;

export interface Signals {
  correctUses: number;
  wrongUses: number;
  approved: boolean;
  daysSinceUse: number | null;
}

export function establishedScore(f: Fragment, s: Signals): number {
  const trust = { A: 0.35, B: 0.28, C: 0.18, D: 0.08, E: 0.04, F: 0 }[f.trust_grade] ?? 0.1;
  const verified = 1 - Math.exp(-0.35 * s.correctUses);
  const penalty = Math.min(0.4, 0.1 * s.wrongUses);
  return clamp(trust + 0.5 * verified + (s.approved ? 0.15 : 0) - penalty);
}

export function freshScore(f: Fragment, s: Signals): number {
  if (s.daysSinceUse === null) return clamp(f.fresh * 0.85);
  return clamp(Math.max(0.05, Math.pow(0.5, s.daysSinceUse / HALF_LIFE_DAYS)) * Math.min(1, 0.6 + 0.1 * f.use_count));
}

const high = (v: number, wasHigh: boolean) => (wasHigh ? v >= DOWN : v >= UP);

export function tierFor(prev: Tier, established: number, fresh: number): Tier {
  const eWas = prev === "front_of_mind" || prev === "dormant";
  const fWas = prev === "front_of_mind" || prev === "on_probation";
  const e = high(established, eWas);
  const f = high(fresh, fWas);
  if (e && f) return "front_of_mind";
  if (e) return "dormant";
  if (f) return "on_probation";
  return "archived";
}

export function consolidate(fragments: Fragment[], signals: Map<string, Signals>, now = Date.now()) {
  const scored = fragments.map((f) => {
    const s = signals.get(f.id) ?? { correctUses: 0, wrongUses: 0, approved: f.type === "learned_rule" && f.status === "active", daysSinceUse: f.last_used_at ? (now - Date.parse(f.last_used_at)) / 86_400_000 : null };
    const established = round(establishedScore(f, s));
    const fresh = round(freshScore(f, s));
    return { id: f.id, established, fresh, tier: tierFor(f.tier, established, fresh), prev: f.tier };
  });
  // Front of mind is loaded into every prompt, so keep it inside a small token budget.
  const front = scored.filter((r) => r.tier === "front_of_mind").sort((a, b) => b.established + b.fresh - (a.established + a.fresh));
  for (const r of front.slice(FRONT_OF_MIND_BUDGET)) r.tier = "dormant";
  return scored;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const round = (v: number) => Math.round(v * 1000) / 1000;
