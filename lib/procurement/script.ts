/**
 * The /procurement-demo timeline. The app's eight steps, in procurement terms, played like the
 * /demo walkthrough: one clock, text that streams, a cursor that clicks. Steps 3 to 8 carry the
 * app's own names and show what those pages do, on Acme Foods' documents; Step 6, Retrieval &
 * answer, is the side-by-side, where the same RFx or negotiation request is drafted with and
 * without company knowledge. Durations follow the content: a draft lasts as long as it takes
 * to type.
 */
import { STEP_WHY } from "../stepWhy";
import { STEPS } from "../steps";
import type { Outcome } from "./draft";
import type { Flow } from "./request";

export type Action = "click" | "type" | "point" | "spotlight";
export type SceneId =
  | "needs-industry" | "needs-questions" | "needs-terms"
  | "model-areas" | "model-links"
  | "src-open" | "src-doc" | "src-table"
  | "ex-run" | "ex-kpis" | "ex-docs" | "ex-graph"
  | "hr-score" | "hr-resolve" | "hr-conflict"
  | "rfq-type" | "rfq-draft" | "rfq-diff" | "rfq-score"
  | "neg-type" | "neg-draft" | "neg-diff" | "neg-gap" | "neg-score"
  | "lm-mark" | "lm-approve" | "lm-reuse"
  | "launch";
/** `cue` names the element the cursor goes to (data-cue); `text` is what a "type" scene types. */
export interface PScene { id: SceneId; cue?: string; action: Action; caption: string; text?: string; ms: number }

/** Each step's title card: a badge, a headline and three chips, as in /demo. */
export interface PStep { n: number; key: string; title: string; short: string; emoji: string; badge: string; headline: string; does: string[] }
const app = (n: number) => STEPS[n - 1];
const why = (n: number) => STEP_WHY[app(n).slug];
export const P_STEPS: PStep[] = [
  { n: 1, key: "needs", title: "Procurement needs", short: "Needs", emoji: "🎯", badge: "Start with your buyers", headline: "What must every buyer get right?", does: ["🏭 Food manufacturing", "❓ Buyers' questions", "📖 Your terms"] },
  { n: 2, key: "model", title: "Procurement knowledge model", short: "Knowledge model", emoji: "🗂️", badge: "Structure the knowledge", headline: "A place for every policy, supplier and price.", does: ["📜 Policies & approvals", "🤝 Suppliers & contracts", "📈 Prices & past RFQs"] },
  // Steps 3 to 8 are called what the app calls them, with the same tutorial badge and headline.
  { n: 3, key: "sources", title: app(3).title, short: app(3).short, emoji: why(3).emoji, badge: why(3).badge, headline: why(3).headline, does: ["🗄️ Contracts & policies", "🧾 ERP invoices", "📈 Market prices"] },
  { n: 4, key: "extract", title: app(4).title, short: app(4).short, emoji: why(4).emoji, badge: why(4).badge, headline: why(4).headline, does: ["📥 Reads every source", "✂️ Pulls out the facts", "🏷️ Tags and links them"] },
  { n: 5, key: "health", title: app(5).title, short: app(5).short, emoji: why(5).emoji, badge: why(5).badge, headline: why(5).headline, does: ["🧹 Data issues", "⚔️ Conflicting values", "📊 One readiness score"] },
  { n: 6, key: "draft", title: app(6).title, short: app(6).short, emoji: why(6).emoji, badge: "RFx & negotiation", headline: "Same request: generic AI vs company context.", does: ["📝 RFx creation", "🤝 Negotiation prep", "✅ Company-fit score"] },
  { n: 7, key: "learn", title: app(7).title, short: app(7).short, emoji: why(7).emoji, badge: why(7).badge, headline: why(7).headline, does: ["👎 Buyer feedback", "✍️ Approved corrections", "♻️ Used in every draft"] },
  { n: 8, key: "launch", title: app(8).title, short: app(8).short, emoji: why(8).emoji, badge: why(8).badge, headline: why(8).headline, does: ["🔎 Knowledge reviewed", "⚠️ Gaps visible", "🚦 Ready to launch"] },
];
export const DRAFT_STEP = 6;

/** The example requests, as clickable chips. The first of each is the one the walkthrough plays. */
export const EXAMPLES: Record<Flow, { label: string; text: string }[]> = {
  rfq: [
    { label: "Corrugated boxes", text: "Create an RFQ for 50,000 corrugated boxes, delivery to Pune plant, monthly for 12 months." },
    { label: "Cold-chain transport", text: "Create an RFQ for refrigerated transport from the Pune plant to the Mumbai DC, 350 trips a month for 12 months." },
    { label: "Glass jars (no history)", text: "Create an RFQ for 10,000 glass jars (500 ml) for the Pune plant." },
  ],
  neg: [
    { label: "Supplier B · film", text: "Prepare for renewal negotiation with Supplier B for packaging film." },
    { label: "Supplier C · boxes", text: "Prepare for renewal negotiation with Supplier C for corrugated boxes." },
    { label: "Supplier E · cold chain", text: "Prepare for renewal negotiation with Supplier E for cold-chain logistics." },
  ],
};
export const FLOW_LABEL: Record<Flow, string> = { rfq: "RFx creation", neg: "Negotiation prep" };

// ------------------------------------------------------------------ timing
/** Narration streams word by word, at the same pace as /demo. */
export const WORD_MS = 320;
/** When the cursor arrives and acts, ms into a scene. */
export const ACT = 850;
/** A request types into the box this fast (ms per character)… */
export const TYPE_MS = 30;
/** …and a draft writes itself this fast. */
export const CHAR_MS = 9;
/** Drafting starts this long after the click. */
export const DRAFT_DELAY = 350;
const HOLD = 1000;

export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
export const streamMs = (s: string) => wordCount(s) * WORD_MS;

/** When each line of a card starts streaming, and how long the card stays up. */
export function plan(lines: string[], first = 300, gap = 180) {
  let t = first;
  const at = lines.map((l) => { const a = t; t += streamMs(l) + gap; return a; });
  return { at, ms: t + HOLD };
}
/** A title card: the badge and headline stream in, then the three chips pop in one after another. */
export const CHIP_MS = 220;
export function titlePlan(s: PStep) {
  const { at, ms } = plan([s.badge, s.headline]);
  const chips = at[1] + streamMs(s.headline) + 120;
  return { at, chips, ms: ms + s.does.length * CHIP_MS };
}
export const END_LINE = "Same AI, same request. The only difference is company knowledge.";

/** Characters a draft types, in order: title, then each section's title and lines. */
export const draftChars = (d: Outcome["generic"]) => d.title.length + d.sections.reduce((n, s) => n + s.title.length + s.lines.reduce((m, l) => m + l.text.length, 0), 0);
export const draftMs = (o: Outcome) => Math.max(draftChars(o.generic), draftChars(o.grounded)) * CHAR_MS;

const sc = (id: SceneId, action: Action, caption: string, cue?: string, min = 0): PScene => ({ id, action, caption, cue, ms: Math.max(min, Math.max(ACT + 900, streamMs(caption)) + HOLD) });

/** The chip a request came from, if any: the cursor clicks it; a request typed by hand goes in the box. */
export const chipCue = (flow: Flow, text: string) => { const k = EXAMPLES[flow].findIndex((e) => e.text === text); return k < 0 ? `input-${flow}` : `chip-${flow}-${k}`; };

export function scenesOf(step: number, out: Record<Flow, Outcome>): PScene[] {
  const typeMs = (f: Flow) => ACT + 300 + out[f].request.text.length * TYPE_MS + HOLD;
  const fit = (f: Flow) => `Company fit: ${out[f].score.generic}/10 versus ${out[f].score.grounded}/10.`;
  switch (step) {
    case 1: return [
      sc("needs-industry", "click", "Pick the industry: food manufacturing.", "industry"),
      sc("needs-questions", "click", "Choose what buyers need answered.", "question", 3600),
      sc("needs-terms", "click", "Say what “qualified supplier” means here.", "meaning"),
    ];
    case 2: return [
      sc("model-areas", "spotlight", "Six areas for everything a buyer needs.", "areas", 3800),
      sc("model-links", "point", "Suppliers, contracts and prices, all connected.", "graph", 4200),
    ];
    case 3: return [
      sc("src-open", "click", "Open any system to look inside.", "sys-contracts", 3800),
      sc("src-doc", "spotlight", "The rules live in documents like this.", "passage", 3800),
      sc("src-table", "click", "Prices and invoices arrive as tables.", "sys-market", 3800),
    ];
    case 4: return [
      sc("ex-run", "click", "Click Extract.", "extract", 3600),
      sc("ex-kpis", "spotlight", "Ten KPIs show what was found.", "kpis", 3800),
      sc("ex-docs", "spotlight", "Each document, with what it learned.", "doc-scorecards", 4600),
      { ...sc("ex-graph", "type", "Explore the knowledge graph.", "graph-search", 4600), text: "Supplier B" },
    ];
    case 5: return [
      sc("hr-score", "spotlight", "One readiness score.", "readiness", 3600),
      sc("hr-resolve", "click", "Resolve with AI, or choose yourself.", "resolve-ai", 4200),
      sc("hr-conflict", "click", "Settle conflicting values.", "prefer", 4000),
    ];
    case 6: return [
      { ...sc("rfq-type", "click", "Ask for an RFQ, like any buyer.", chipCue("rfq", out.rfq.request.text)), ms: typeMs("rfq") },
      { ...sc("rfq-draft", "click", "Same request. Both draft it live.", "draft-rfq"), ms: ACT + DRAFT_DELAY + draftMs(out.rfq) + HOLD },
      sc("rfq-diff", "click", "Every company fact cites its source.", "cite-pay", 4400),
      sc("rfq-score", "spotlight", fit("rfq"), "panes", 4400),
      { ...sc("neg-type", "click", "Now prep a renewal negotiation.", chipCue("neg", out.neg.request.text)), ms: typeMs("neg") },
      { ...sc("neg-draft", "click", "Targets come from real price history.", "draft-neg"), ms: ACT + DRAFT_DELAY + draftMs(out.neg) + HOLD },
      sc("neg-diff", "spotlight", "A guess on the left. Evidence on the right.", "line-target-c", 3800),
      sc("neg-gap", "spotlight", "Missing data? It says “I don't know”.", "gap", 3800),
      sc("neg-score", "spotlight", fit("neg"), "panes", 4400),
    ];
    case 7: return [
      sc("lm-mark", "click", "Mark a wrong line, add a hint.", "thumbs-down", ACT + 400 + HINT.length * HINT_MS + HOLD),
      sc("lm-approve", "click", "Approve it. It becomes a rule.", "approve", 3800),
      sc("lm-reuse", "spotlight", "The next draft uses it.", "reuse", 3600),
    ];
    default: return [sc("launch", "click", "All green? Mark ready to launch.", "launch-btn", 3800)];
  }
}

/** Step 7: the buyer's hint on a cold-chain draft, typed this fast. */
export const HINT = "Cap diesel revisions at 3% a quarter, like the film contract.";
export const HINT_MS = 40;

export type PBeat =
  | { kind: "title"; step: number; ms: number }
  | { kind: "scene"; step: number; scene: PScene; ms: number }
  | { kind: "end"; step: number; ms: number };

export function beats(out: Record<Flow, Outcome>): PBeat[] {
  const b: PBeat[] = [];
  for (const s of P_STEPS) {
    b.push({ kind: "title", step: s.n, ms: titlePlan(s).ms });
    for (const scene of scenesOf(s.n, out)) b.push({ kind: "scene", step: s.n, scene, ms: scene.ms });
  }
  b.push({ kind: "end", step: P_STEPS.length, ms: plan([END_LINE]).ms + 1500 });
  return b;
}

export const flowOf = (id: SceneId): Flow | null => (id.startsWith("rfq-") ? "rfq" : id.startsWith("neg-") ? "neg" : null);
