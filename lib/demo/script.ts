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

export const CHAPTERS: Chapter[] = [
  {
    key: "overview",
    scenes: [
      s("overview", "title", "spotlight", "Welcome. The Overview is home base: eight steps turn your data and documents into a context database your AI can trust."),
      s("overview", "steps", "zoom", "Every step shows where it stands. Finished steps get a ✓, and the next one is always marked."),
      s("overview", "next", "click", "Click Continue to pick up exactly where you left off."),
    ],
    features: ["Your journey across the eight steps, with status for each", "Accuracy with the schema alone vs with full context", "Counts of extracted knowledge and questions asked", "One button to your next step"],
    benefits: ["Always know what to do next", "See the value: accuracy climbs as context is added", "Your progress is saved to your account"],
  },
  {
    key: "intent",
    scenes: [
      s("intent-world", "energy", "click", "Pick your industry. Each one comes with its own company, data and documents to work with."),
      s("intent-world", "other", "point", "Not listed? Choose Something else and describe your business in your own words."),
      s("intent-areas", "drilling", "click", "Pick the parts of the business you work with, for example Drilling performance."),
      s("intent-areas", "continue", "click", "Then click Continue."),
      s("intent-questions", "q1", "click", "Choose the questions you'd ask your data…"),
      s("intent-questions", "q2", "click", "…as many as you like."),
      s("intent-questions", "own", "click", "Or click here to add your team's own question in plain words."),
      s("intent-meaning", "option", "click", "Where a word means different things to different teams, say which one you mean. Here: downtime is only unplanned breakdowns."),
      s("intent-meaning", "continue", "click", "Click Continue. Not sure? Pick “It depends on the report”."),
      s("intent-summary", "summary", "spotlight", "A summary of what was learned: your areas, questions and meanings. Refine it by chatting with Wis."),
      s("intent-summary", "looks", "click", "Click Looks good. This shapes the context database in Step 2."),
    ],
    features: ["Industry worlds with realistic data and documents", "Questions grouped by business area, plus your own", "“Same word, different meaning” only for the terms your questions hinge on", "A summary you can refine by chatting with Wis"],
    benefits: ["Everything that follows is aimed at the questions people really ask", "Ambiguity is settled up front, not discovered in a wrong answer", "One decision per screen: done in minutes"],
  },
  {
    key: "model",
    scenes: [
      s("model-overview", "readiness", "spotlight", "Your context database, drafted for you from industry defaults and your Step 1 answers. Readiness shows which of your questions are covered."),
      s("model-overview", "concepts", "zoom", "Six areas: concepts, documents, entities, fields, rules and metrics, each already filled with industry defaults."),
      s("model-overview", "deck", "click", "Open the Review deck to make the defaults yours, one card at a time."),
      s("model-deck", "keep", "click", "Keep a card if it's right for you…"),
      s("model-deck", "notus", "point", "…or set it aside with Not for us. Every choice can be undone."),
      s("model-overview", "map", "click", "The Model map shows how terms, documents, data and rules connect."),
      s("model-map", "metrics", "click", "Click a cluster to see its most connected items."),
      s("model-stores", "stores", "spotlight", "Under the hood: a vector database, a structured database and a text vault, with short- and long-term memory."),
      s("model-item", "title", "spotlight", "Every item has a full profile: what it means, what else it's called, and the meanings in play."),
      s("model-item", "edit", "click", "Click Edit to change the definition, owner or scope."),
      s("model-review", "blocking", "click", "Before approving, settle the blockers: open one and choose a meaning."),
      s("model-review", "approve", "click", "Acknowledge the warnings, then Approve model. Each approval is a version you can compare and restore."),
    ],
    features: ["Six areas with hundreds of industry defaults, never a blank form", "Review deck, model map and a full profile for every item", "Wis suggests changes; nothing applies until you accept", "Readiness findings, approval, versions, and YAML/JSON import and export"],
    benefits: ["Every piece of knowledge has a place, an owner and evidence", "Start from defaults instead of a blank page", "Nothing changes without someone's approval"],
  },
  {
    key: "sources",
    scenes: [
      s("sources", "warehouse", "spotlight", "Every system your knowledge lives in: warehouses, business apps, live historians, drives, chat and files."),
      s("sources", "drive", "click", "Open a system to see what's inside, for example the Engineering shared drive."),
      s("sources-drive", "npt", "click", "Click a file to preview it."),
      s("sources-doc", "passage", "spotlight", "The rules live in documents like this one: “Downtime means unplanned breakdown time only”."),
    ],
    features: ["A connector card for each kind of system", "Browse tables with their rows and columns, and documents with their text", "Preview any file before extracting", "See how your sources fill the context database"],
    benefits: ["Data and documents side by side", "Know what's there before anything is extracted", "Every rule can point back to real evidence"],
  },
  {
    key: "context",
    scenes: [
      s("context-start", "sources", "point", "Choose the documents to read."),
      s("context-start", "extract", "click", "Click Extract. Each document becomes small, typed pieces: definitions, rules, exceptions."),
      s("context-kpis", "kpis", "spotlight", "Ten KPIs show what extraction produced: documents, fragments, entities, relationships, traceability and more."),
      s("context-kpis", "next", "click", "Scroll the cards sideways, and open any card for its details."),
      s("context-info", "metrics", "click", "Extracted information is filed into the six areas of your context database."),
      s("context-info", "search", "type", "Search for anything, for example report day.", "report day"),
      s("context-graph", "search", "type", "Explore the knowledge graph one item at a time: search for cost per foot…", "cost per foot (finance)"),
      s("context-graph-open", "item", "spotlight", "…and see its direct connections, including a conflict between Finance and Ops."),
      s("context-graph-open", "explore", "click", "Explore a connection to follow it. Your trail lets you step back."),
    ],
    features: ["Typed fragments, each with its source passage, owner, trust grade and confidence", "Ten extraction KPIs", "Everything filed into the six context database areas", "A knowledge graph you explore outward, with a trail, filters and a list view"],
    benefits: ["Knowledge is ready before anyone asks", "Every piece traces back to the exact passage", "Shorter same-meaning text means fewer tokens sent to the AI"],
  },
  {
    key: "messiness",
    scenes: [
      s("mess-ready", "score", "spotlight", "One score says how ready your context database is to answer."),
      s("mess-ready", "parts", "zoom", "It's built from six parts you can act on: questions covered, issues resolved, conflicts settled, and more."),
      s("mess-ready", "gain", "click", "Biggest gain next takes you straight to the fix that raises the score most."),
      s("mess-clusters", "cluster", "click", "Problems are grouped into clusters. Pick one, for example Identity & duplicates."),
      s("mess-clusters", "details", "click", "Details explain in plain English how it was found and what it means for answers."),
      s("mess-resolve", "options", "spotlight", "Resolve issues one at a time. Wis ranks the ways to fix each one."),
      s("mess-resolve", "ai", "click", "Click ✨ Resolve with AI to apply Wis's recommendation…"),
      s("mess-resolve", "save", "click", "…or pick another option and click Save my choice. Every resolution is recorded."),
      s("mess-health", "branch", "click", "Conflicting definitions are tested on your data. Branch by scope keeps each team's meaning."),
    ],
    features: ["Generic checks on the data and on how documents were read", "Clusters and root causes: which tags each problem makes unreliable", "Resolve with AI or by hand, recorded with who chose what", "Conflicts tested on your data, and one readiness score"],
    benefits: ["Traps are found before they mislead your AI", "Every handling decision is explicit and approved", "One number to track, and the biggest gain always one click away"],
  },
  {
    key: "ask",
    scenes: [
      s("ask-question", "question", "type", "Type a question in plain English…", "What is the cost per foot of wellbore W-001-MB?"),
      s("ask-question", "ask", "click", "…and click Ask."),
      s("ask-abstain", "abstain", "spotlight", "Two sources disagree, so it says so instead of guessing."),
      s("ask-abstain", "persona", "click", "Choose whose meaning to use, for example Finance."),
      s("ask-answer", "answer", "spotlight", "Now it answers, with the SQL it ran and the checks it passed."),
      s("ask-answer", "sql", "zoom", "The SQL is built from the context it used, and runs read-only."),
      s("ask-retrieval", "lit", "spotlight", "Retrieval shows which pieces of context lit up for a question, and why."),
    ],
    features: ["Routing and retrieval that lights up the right context", "SQL built from that context, run read-only and checked", "An honest “I don't know” when context is thin or conflicting", "Every answer lists the context it used"],
    benefits: ["Answers you can verify", "No confident wrong numbers", "You see exactly what the AI relied on"],
  },
  {
    key: "learn",
    scenes: [
      s("learn-feedback", "hint", "type", "Wrong answer? Say what you expected…", "should be 8 rows"),
      s("learn-feedback", "wrong", "click", "…and click Wrong."),
      s("learn-variants", "match", "spotlight", "It tries variants and finds the one that matches your hint."),
      s("learn-variants", "approve", "click", "Approve & re-ask: the correction becomes a learned rule, once approved."),
      s("learn-memory", "predict", "click", "Make a prediction: does accuracy only go up as documents are added?"),
      s("learn-memory", "consolidate", "click", "Run consolidation to sort memory into tiers, like short-term memory becoming long-term."),
      s("learn-ladder", "reveal", "spotlight", "The accuracy ladder shows what each document adds, surprise included."),
    ],
    features: ["👍 / 👎 with a hint turns into a learned rule", "Nothing is learned without approval", "Memory tiers and consolidation", "The accuracy ladder and heatmap"],
    benefits: ["Every approved correction is reused", "The most useful context stays front of mind", "Proof that it gets better"],
  },
  {
    key: "launch",
    scenes: [
      s("launch", "checklist", "spotlight", "A final checklist: an approved version, no open conflicts, answers tried and checked, memory consolidated."),
      s("launch", "mark", "click", "When it's all green, click Mark ready to launch."),
    ],
    features: ["One readiness checklist", "Accuracy on the evaluation set", "Known limitations written down", "Owners and approvals"],
    benefits: ["Know what your AI knows before people rely on it", "One sign-off for the meaning behind every answer"],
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
const HOLD = 1300;

/** When each line of a card starts streaming (ms from the card's start), and how long the card stays up. */
export function plan(lines: string[], first = 350, gap = 260) {
  let t = first;
  const at = lines.map((l) => { const a = t; t += streamMs(l) + gap; return a; });
  return { at, ms: t + HOLD };
}
/** A chapter's title card: badge, headline, then the three things it does. */
export const titleLines = (key: WhyKey) => [STEP_WHY[key].badge, STEP_WHY[key].headline, ...STEP_WHY[key].does.map(([, l]) => l)];
/** A chapter's closing card: features, benefits, then the two comparison rows. */
export const summaryLines = (c: Chapter) => [...c.features, ...c.benefits, `Traditional RAG: ${STEP_WHY[c.key].rag}`, `Context Database: ${STEP_WHY[c.key].here}`];

/** A scene lasts for the cursor's move and the action (or typing), or the caption's stream, whichever is longer. */
export function sceneMs(sc: Scene) {
  if (sc.ms) return sc.ms;
  const act = 900 + (sc.action === "type" ? 400 + (sc.text?.length ?? 0) * 55 : 600);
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
