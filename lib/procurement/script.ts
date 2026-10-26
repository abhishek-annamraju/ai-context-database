/**
 * The /procurement-demo timeline. The app's eight steps, in procurement terms, played like the
 * /demo walkthrough: one clock, text that streams, a cursor that clicks. Steps 3 to 8 carry the
 * app's own names and show what those pages do, on Acme Foods' documents; Step 6, Retrieval &
 * answer, is the side-by-side, where the same RFx or negotiation request is drafted with and
 * without company knowledge. Durations follow the content: a draft lasts as long as it takes
 * to type.
 */
import { ACT, HOLD, beatsOf, scene, type Action, type Beat, type PlayerStep, type Scene } from "../demos/player";
import { STEP_WHY } from "../stepWhy";
import { STEPS } from "../steps";
import type { Outcome } from "./draft";
import type { Flow } from "./request";

export { ACT, CHIP_MS, WORD_MS, plan, streamMs, titlePlan, wordCount, type Action } from "../demos/player";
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
export type PScene = Scene<SceneId>;
export type PStep = PlayerStep;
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

// ------------------------------------------------------------------ timing (the shared pace is in lib/demos/player.ts)
/** A request types into the box this fast (ms per character)… */
export const TYPE_MS = 30;
/** …and a draft writes itself this fast. */
export const CHAR_MS = 9;
/** Drafting starts this long after the click. */
export const DRAFT_DELAY = 350;

export const END_LINE = "Same AI, same request. The only difference is company knowledge.";

/** Characters a draft types, in order: title, then each section's title and lines. */
export const draftChars = (d: Outcome["generic"]) => d.title.length + d.sections.reduce((n, s) => n + s.title.length + s.lines.reduce((m, l) => m + l.text.length, 0), 0);
export const draftMs = (o: Outcome) => Math.max(draftChars(o.generic), draftChars(o.grounded)) * CHAR_MS;

const sc = (id: SceneId, action: Action, caption: string, cue?: string, min = 0): PScene => scene(id, action, caption, cue, min);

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

export type PBeat = Beat<PScene>;

export const beats = (out: Record<Flow, Outcome>): PBeat[] => beatsOf(P_STEPS, (n) => scenesOf(n, out), END_LINE);

export const flowOf = (id: SceneId): Flow | null => (id.startsWith("rfq-") ? "rfq" : id.startsWith("neg-") ? "neg" : null);
