/**
 * The timeline behind the public demo players (/procurement-demo, /revenue-gtm-demo), played like
 * the /demo walkthrough: each step opens with a title card, then moments ("scenes") where a
 * cursor clicks, types or points while a subtitle streams. Durations follow the content: a
 * caption lasts as long as it takes to read.
 */
export type Action = "click" | "type" | "point" | "spotlight";
/** `cue` names the element the cursor goes to (data-cue); `text` is what a "type" scene types. */
export interface Scene<Id extends string = string> { id: Id; cue?: string; action: Action; caption: string; text?: string; ms: number }
/** Each step's title card: a badge, a headline and three chips, as in /demo. */
export interface PlayerStep { n: number; key: string; title: string; short: string; emoji: string; badge: string; headline: string; does: string[] }
export type Beat<S extends Scene = Scene> =
  | { kind: "title"; step: number; ms: number }
  | { kind: "scene"; step: number; scene: S; ms: number }
  | { kind: "end"; step: number; ms: number };

/** Narration streams word by word, at the same pace as /demo. */
export const WORD_MS = 320;
/** When the cursor arrives and acts, ms into a scene. */
export const ACT = 850;
/** How long a finished moment stays up. */
export const HOLD = 1000;
/** Title-card chips pop in this far apart. */
export const CHIP_MS = 220;

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
export const streamMs = (s: string) => wordCount(s) * WORD_MS;

/** When each line of a card starts streaming, and how long the card stays up. */
export function plan(lines: string[], first = 300, gap = 180) {
  let t = first;
  const at = lines.map((l) => { const a = t; t += streamMs(l) + gap; return a; });
  return { at, ms: t + HOLD };
}
/** A title card: the badge and headline stream in, then the three chips pop in one after another. */
export function titlePlan(s: PlayerStep) {
  const { at, ms } = plan([s.badge, s.headline]);
  const chips = at[1] + streamMs(s.headline) + 120;
  return { at, chips, ms: ms + s.does.length * CHIP_MS };
}

/** A moment long enough to read its caption and watch the cursor act, and at least `min` ms. */
export const scene = <Id extends string>(id: Id, action: Action, caption: string, cue?: string, min = 0): Scene<Id> =>
  ({ id, action, caption, cue, ms: Math.max(min, Math.max(ACT + 900, streamMs(caption)) + HOLD) });

/** The whole timeline: each step's title card and scenes, then the end card. */
export function beatsOf<S extends Scene>(steps: PlayerStep[], scenesOf: (step: number) => S[], endLine: string, endExtra = 1500): Beat<S>[] {
  const b: Beat<S>[] = [];
  for (const s of steps) {
    b.push({ kind: "title", step: s.n, ms: titlePlan(s).ms });
    for (const sc of scenesOf(s.n)) b.push({ kind: "scene", step: s.n, scene: sc, ms: sc.ms });
  }
  b.push({ kind: "end", step: steps.length, ms: plan([endLine]).ms + endExtra });
  return b;
}
