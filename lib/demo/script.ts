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
/** features and benefits show as chips; `here` is the closing ✅ Context Database line. */
export interface Chapter { key: WhyKey; scenes: Scene[]; features: string[]; benefits: string[]; here: string }

const s = (shot: string, target: string | undefined, action: Action, caption: string, text?: string): Scene => ({ shot, target, action, caption, text });

// Kept short on purpose: a few moments per page, captions of a few words, features and benefits as chips.
export const CHAPTERS: Chapter[] = [
  {
    key: "overview",
    scenes: [
      s("overview", "steps", "spotlight", "Eight steps from raw data to trusted answers."),
      s("overview", "next", "click", "Continue where you left off."),
    ],
    features: ["Business-first approach", "Connected knowledge", "Evidence-backed answers"],
    benefits: ["AI that understands your business", "More reliable answers"],
    here: "Builds knowledge around your needs, domain, and data.",
  },
  {
    key: "intent",
    scenes: [
      s("intent-world", "energy", "click", "Pick your industry."),
      s("intent-questions", "q1", "click", "Choose the questions you'd ask."),
      s("intent-meaning", "option", "click", "Say which meaning your team uses."),
    ],
    features: ["Your industry & domain", "Your business questions", "Your terms & meanings"],
    benefits: ["Built around what matters to you", "Fewer misunderstandings later"],
    here: "Starts with your needs and priorities.",
  },
  {
    key: "model",
    scenes: [
      s("model-overview", "concepts", "spotlight", "Six areas, prefilled with industry defaults."),
      s("model-deck", "keep", "click", "Keep or set aside, card by card."),
      s("model-map", "metrics", "click", "See how everything connects."),
      s("model-review", "approve", "click", "Approve it. Every version is saved."),
    ],
    features: ["Organized knowledge", "Connected concepts", "Business rules & relationships"],
    benefits: ["A place for every kind of knowledge", "Meaning that stays consistent"],
    here: "Structures knowledge around how your business works.",
  },
  {
    key: "sources",
    scenes: [
      s("sources", "drive", "click", "Open any system to look inside."),
      s("sources-doc", "passage", "spotlight", "The rules live in documents like this."),
    ],
    features: ["Your databases", "Your documents", "Your other sources"],
    benefits: ["One connected knowledge base", "Context backed by evidence"],
    here: "Connects your information to what it means for your business.",
  },
  {
    key: "context",
    scenes: [
      s("context-start", "extract", "click", "Click Extract."),
      s("context-kpis", "kpis", "spotlight", "Ten KPIs show what was found."),
      s("context-graph", "search", "type", "Explore the knowledge graph.", "cost per foot"),
    ],
    features: ["AI-powered extraction", "Relevant facts & rules", "Source-linked knowledge"],
    benefits: ["Less noise, more relevance", "Knowledge ready to use"],
    here: "Extracts and organizes information that matters to you.",
  },
  {
    key: "messiness",
    scenes: [
      s("mess-ready", "score", "spotlight", "One readiness score."),
      s("mess-resolve", "ai", "click", "Resolve with AI, or choose yourself."),
      s("mess-health", "branch", "click", "Settle conflicting definitions."),
    ],
    features: ["Missing information", "Conflicting meanings", "Stale data & handling rules"],
    benefits: ["Catch issues before they mislead", "Know what needs fixing"],
    here: "Surfaces data problems before they undermine your answers.",
  },
  {
    key: "ask",
    scenes: [
      s("ask-question", "question", "type", "Ask in plain English.", "Cost per foot of W-001-MB?"),
      s("ask-abstain", "abstain", "spotlight", "Sources disagree? It says so."),
      s("ask-answer", "answer", "spotlight", "Answers come with SQL and checks."),
    ],
    features: ["Business-aware retrieval", "Answer logic checks", "Source evidence"],
    benefits: ["Answers that fit your business", "See where answers came from"],
    here: "Answers using business meaning, data, and evidence.",
  },
  {
    key: "learn",
    scenes: [
      s("learn-feedback", "wrong", "click", "Mark a wrong answer, add a hint."),
      s("learn-variants", "approve", "click", "Approve it. It becomes a rule."),
      s("learn-ladder", "reveal", "spotlight", "Watch accuracy climb."),
    ],
    features: ["Your feedback", "Reviewed corrections", "Reusable knowledge"],
    benefits: ["Improvements that carry forward", "Less repeated correction"],
    here: "Turns approved corrections into knowledge for future answers.",
  },
  {
    key: "launch",
    scenes: [
      s("launch", "mark", "click", "All green? Mark ready to launch."),
    ],
    features: ["Knowledge review", "Conflict visibility", "Readiness checks"],
    benefits: ["Know what your AI knows", "Launch with fewer surprises"],
    here: "Makes knowledge gaps and unresolved issues visible before launch.",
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
export const WORD_MS = 320;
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
export const summaryLines = (c: Chapter) => [...c.features, ...c.benefits, `Context Database: ${c.here}`];

/** A scene lasts for the cursor's move and the action (or typing), or the caption's stream, whichever is longer. */
export function sceneMs(sc: Scene) {
  if (sc.ms) return sc.ms;
  const act = 900 + (sc.action === "type" ? 300 + (sc.text?.length ?? 0) * 55 : 500);
  return Math.max(act, streamMs(sc.caption)) + HOLD;
}

/** The closing card's line. */
export const END_LINE = "AI needs context, not just content.";

export function beats(): Beat[] {
  const out: Beat[] = [];
  CHAPTERS.forEach((c, i) => {
    out.push({ kind: "title", chapter: i, ms: plan(titleLines(c.key)).ms });
    for (const sc of c.scenes) out.push({ kind: "scene", chapter: i, scene: sc, ms: sceneMs(sc) });
    out.push({ kind: "summary", chapter: i, ms: plan(summaryLines(c)).ms });
  });
  out.push({ kind: "end", chapter: CHAPTERS.length - 1, ms: plan([END_LINE]).ms });
  return out;
}

export const stepOf = (key: WhyKey) => STEPS.find((x) => x.slug === key) ?? null;
export const chapterTitle = (key: WhyKey) => { const st = stepOf(key); return st ? `Step ${st.n} · ${st.title}` : "Overview"; };
export const chapterHash = (key: WhyKey) => { const st = stepOf(key); return st ? `step-${st.n}` : "overview"; };
