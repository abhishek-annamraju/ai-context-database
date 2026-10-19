/**
 * The /demo walkthrough: one chapter per page (the Overview, then the eight steps). Each chapter
 * opens with that step's tutorial card (lib/stepWhy.ts), plays scenes over real screenshots
 * (lib/demo/shots.json, captured by scripts/demo-shots.ts): where to click, what to type, what
 * to look at; and closes with the page's features and benefits.
 */
import { STEP_WHY } from "../stepWhy";
import { STEPS } from "../steps";
import shotsJson from "./shots.json";

export type WhyKey = keyof typeof STEP_WHY;
export interface Box { x: number; y: number; w: number; h: number }
export interface Shot { w: number; h: number; src: string; url: string; targets: Record<string, Box> }
export const SHOTS = shotsJson as Record<string, Shot>;

/** point: look here · click: press it · type: fill it in · spotlight: dim the rest · zoom: move in close. */
export type Action = "point" | "click" | "type" | "spotlight" | "zoom";
export interface Scene { shot: string; target?: string; action: Action; text?: string; caption: string; ms?: number }
export interface Chapter { key: WhyKey; scenes: Scene[]; features: string[]; benefits: string[] }

const s = (shot: string, target: string | undefined, action: Action, caption: string, text?: string): Scene => ({ shot, target, action, caption, text });

// Kept short on purpose: a few moments per page, captions of a few words, features and benefits as chips.
export const CHAPTERS: Chapter[] = [
  {
    key: "overview",
    scenes: [
      s("overview", "steps", "spotlight", "Eight steps from raw data to trusted answers."),
      s("overview", "next", "click", "Continue where you left off."),
    ],
    features: ["Journey at a glance", "Accuracy before vs after", "Next step in one click"],
    benefits: ["Always know what's next", "See the value grow"],
  },
  {
    key: "intent",
    scenes: [
      s("intent-world", "energy", "click", "Pick your industry."),
      s("intent-questions", "q1", "click", "Choose the questions you'd ask."),
      s("intent-meaning", "option", "click", "Say which meaning your team uses."),
    ],
    features: ["Industry worlds", "Your own questions", "Meanings pinned up front"],
    benefits: ["Built around real questions", "No ambiguity later"],
  },
  {
    key: "model",
    scenes: [
      s("model-overview", "concepts", "spotlight", "Six areas, prefilled with industry defaults."),
      s("model-deck", "keep", "click", "Keep or set aside, card by card."),
      s("model-map", "metrics", "click", "See how everything connects."),
      s("model-review", "approve", "click", "Approve it. Every version is saved."),
    ],
    features: ["Six prefilled areas", "Review deck and map", "Approval and versions"],
    benefits: ["Never a blank page", "Nothing changes unapproved"],
  },
  {
    key: "sources",
    scenes: [
      s("sources", "drive", "click", "Open any system to look inside."),
      s("sources-doc", "passage", "spotlight", "The rules live in documents like this."),
    ],
    features: ["Every system in one place", "Tables and documents", "Instant previews"],
    benefits: ["See before you extract", "Evidence for every rule"],
  },
  {
    key: "context",
    scenes: [
      s("context-start", "extract", "click", "Click Extract."),
      s("context-kpis", "kpis", "spotlight", "Ten KPIs show what was found."),
      s("context-graph", "search", "type", "Explore the knowledge graph.", "cost per foot"),
    ],
    features: ["Typed, traced fragments", "Ten extraction KPIs", "Knowledge graph explorer"],
    benefits: ["Ready before you ask", "Every fact traceable"],
  },
  {
    key: "messiness",
    scenes: [
      s("mess-ready", "score", "spotlight", "One readiness score."),
      s("mess-resolve", "ai", "click", "Resolve with AI, or choose yourself."),
      s("mess-health", "branch", "click", "Settle conflicting definitions."),
    ],
    features: ["Issue clusters and root causes", "Resolve with AI", "Tested conflicts"],
    benefits: ["Traps caught early", "Every fix recorded"],
  },
  {
    key: "ask",
    scenes: [
      s("ask-question", "question", "type", "Ask in plain English.", "Cost per foot of W-001-MB?"),
      s("ask-abstain", "abstain", "spotlight", "Sources disagree? It says so."),
      s("ask-answer", "answer", "spotlight", "Answers come with SQL and checks."),
    ],
    features: ["SQL from your context", "Checked, read-only", "Honest “I don't know”"],
    benefits: ["Answers you can verify", "No confident wrong numbers"],
  },
  {
    key: "learn",
    scenes: [
      s("learn-feedback", "wrong", "click", "Mark a wrong answer, add a hint."),
      s("learn-variants", "approve", "click", "Approve it. It becomes a rule."),
      s("learn-ladder", "reveal", "spotlight", "Watch accuracy climb."),
    ],
    features: ["Feedback becomes rules", "Memory tiers", "Accuracy ladder"],
    benefits: ["Corrections are reused", "Proof it improves"],
  },
  {
    key: "launch",
    scenes: [
      s("launch", "mark", "click", "All green? Mark ready to launch."),
    ],
    features: ["One readiness checklist", "Known limits", "Owners and sign-off"],
    benefits: ["Launch with confidence", "Know what your AI knows"],
  },
];

// ------------------------------------------------------------------ timeline
export type Beat =
  | { kind: "title"; chapter: number; ms: number }
  | { kind: "scene"; chapter: number; scene: Scene; ms: number }
  | { kind: "summary"; chapter: number; ms: number }
  | { kind: "end"; chapter: number; ms: number };

// Text streams in word by word, like narration, and each moment lasts as long as its text takes
// to stream plus a short beat to read the last words: nothing sits still for long.
export const WORD_MS = 110;
export const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;
export const streamMs = (t: string) => wordCount(t) * WORD_MS;
const HOLD = 1000;

/** When each line of a card starts streaming (ms from the card's start), and how long the card stays up. */
export function plan(lines: string[], first = 300, gap = 180) {
  let t = first;
  const at = lines.map((l) => { const a = t; t += streamMs(l) + gap; return a; });
  return { at, ms: t + HOLD };
}
/** A chapter's title card: badge, headline, then the three things it does. */
export const titleLines = (key: WhyKey) => [STEP_WHY[key].badge, STEP_WHY[key].headline, ...STEP_WHY[key].does.map(([, l]) => l)];
/** A chapter's closing card: features, benefits, then what the Context Database does differently. */
export const summaryLines = (c: Chapter) => [...c.features, ...c.benefits, `Context Database: ${STEP_WHY[c.key].here}`];

/** A scene lasts for the cursor's move and the action (or typing), or the caption's stream, whichever is longer. */
export function sceneMs(sc: Scene) {
  if (sc.ms) return sc.ms;
  const act = 900 + (sc.action === "type" ? 300 + (sc.text?.length ?? 0) * 55 : 500);
  return Math.max(act, streamMs(sc.caption)) + HOLD;
}

export function beats(): Beat[] {
  const out: Beat[] = [];
  CHAPTERS.forEach((c, i) => {
    out.push({ kind: "title", chapter: i, ms: plan(titleLines(c.key)).ms });
    for (const sc of c.scenes) out.push({ kind: "scene", chapter: i, scene: sc, ms: sceneMs(sc) });
    out.push({ kind: "summary", chapter: i, ms: plan(summaryLines(c)).ms });
  });
  out.push({ kind: "end", chapter: CHAPTERS.length - 1, ms: 0 });
  return out;
}

export const stepOf = (key: WhyKey) => STEPS.find((x) => x.slug === key) ?? null;
export const chapterTitle = (key: WhyKey) => { const st = stepOf(key); return st ? `Step ${st.n} · ${st.title}` : "Overview"; };
export const chapterHash = (key: WhyKey) => { const st = stepOf(key); return st ? `step-${st.n}` : "overview"; };
