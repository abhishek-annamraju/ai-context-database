/**
 * The nine steps as a journey: what counts as "done" for each, and what comes next.
 * Done means the person did the step's real work, not that they visited the page
 * (except for the two read-only report steps, where looking is the work).
 */
import { STEPS } from "./steps";

export interface Progress {
  profile: { readiness: number } | null;
  loadedDocs: number;
  resolved: number;
  pending: number;
  queries: number;
  up: number;
  down: number;
  consolidated: boolean;
  /** Step 2: an approved version of the context database exists. */
  modelApproved?: boolean;
  modelVersion?: number | null;
  /** Step 9: someone marked the workspace ready to launch. */
  launched?: boolean;
}

export type StepSlug = (typeof STEPS)[number]["slug"];

export function stepDone(slug: StepSlug, p: Progress | null, visited: string[]): boolean {
  if (!p) return false;
  switch (slug) {
    case "intent": return !!p.profile;
    case "model": return !!p.modelApproved;
    case "sources":
    case "messiness": return visited.includes(slug);
    case "context": return p.loadedDocs > 0;
    case "health": return p.resolved > 0;
    case "ask": return p.queries > 0 && visited.includes("ask");
    case "learn": return p.up + p.down > 0 && p.consolidated;
    case "launch": return !!p.launched;
  }
}

export function journey(p: Progress | null, visited: string[]) {
  const steps = STEPS.map((s) => ({ ...s, done: stepDone(s.slug, p, visited) }));
  const next = steps.find((s) => !s.done) ?? null;
  return { steps, done: steps.filter((s) => s.done).length, total: steps.length, next };
}

export const neighbours = (slug: StepSlug) => {
  const i = STEPS.findIndex((s) => s.slug === slug);
  return { prev: STEPS[i - 1] ?? null, next: STEPS[i + 1] ?? null, current: STEPS[i] };
};
