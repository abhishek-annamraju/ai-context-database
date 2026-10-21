/**
 * The /procurement-demo timeline. The app's eight steps, in procurement terms, played like the
 * /demo walkthrough: one clock, text that streams, a cursor that clicks. Steps 1, 2, 3 and 6 get
 * the most time; Step 6 is the side-by-side, where the same request is drafted with and without
 * company knowledge. Durations follow the content: a draft lasts as long as it takes to type.
 */
import type { Outcome } from "./draft";
import type { Flow } from "./request";

export type Action = "click" | "type" | "point" | "spotlight";
export type SceneId =
  | "needs-industry" | "needs-questions" | "needs-terms"
  | "model-areas" | "model-links"
  | "docs-load" | "docs-learned" | "docs-prices"
  | "extract" | "issues"
  | "rfq-type" | "rfq-draft" | "rfq-diff" | "rfq-score"
  | "neg-type" | "neg-draft" | "neg-diff" | "neg-gap" | "neg-score"
  | "learn" | "launch";
/** `cue` names the element the cursor goes to (data-cue). */
export interface PScene { id: SceneId; cue?: string; action: Action; caption: string; ms: number }

export interface PStep { n: number; key: string; title: string; short: string; emoji: string; focus?: boolean; badge?: string; headline?: string }
export const P_STEPS: PStep[] = [
  { n: 1, key: "needs", title: "Procurement needs", short: "Needs", emoji: "🎯", focus: true, badge: "Start with your buyers", headline: "What must every buyer get right?" },
  { n: 2, key: "model", title: "Procurement knowledge model", short: "Knowledge model", emoji: "🗂️", focus: true, badge: "Structure the knowledge", headline: "A place for every policy, supplier and price." },
  { n: 3, key: "docs", title: "Company documents", short: "Documents", emoji: "📄", focus: true, badge: "Load company knowledge", headline: "Documents become facts with sources." },
  { n: 4, key: "extract", title: "Terms & clauses", short: "Terms & clauses", emoji: "🏷️" },
  { n: 5, key: "issues", title: "Supplier risks & data gaps", short: "Risks & gaps", emoji: "🩺" },
  { n: 6, key: "draft", title: "RFx & negotiation", short: "RFx & negotiation", emoji: "✍️", focus: true, badge: "The difference", headline: "Generic AI and company context, side by side." },
  { n: 7, key: "learn", title: "Learn from outcomes", short: "Learn", emoji: "🔁" },
  { n: 8, key: "launch", title: "Review & roll out", short: "Roll out", emoji: "🚀" },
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
export const titleLines = (s: PStep) => [s.badge ?? "", s.headline ?? ""];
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
      sc("model-areas", "spotlight", "Six areas, filled from your documents.", "areas", 3800),
      sc("model-links", "point", "Suppliers, contracts and prices, all connected.", "graph", 4200),
    ];
    case 3: return [
      sc("docs-load", "click", "Load the sample company: Acme Foods.", "load", 4000),
      sc("docs-learned", "spotlight", "Each document becomes facts with sources.", "doc-scorecards", 5000),
      sc("docs-prices", "spotlight", "Twelve months of prices, ready for targets.", "doc-prices", 4200),
    ];
    case 4: return [sc("extract", "spotlight", "Every fact keeps its source line.", "kpis", 3800)];
    case 5: return [sc("issues", "spotlight", "Risks and gaps, flagged before drafting.", "issues", 4200)];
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
    case 7: return [sc("learn", "click", "Approve a buyer's correction. It becomes a rule.", "approve", 4200)];
    default: return [sc("launch", "click", "All checks green? Roll out to buyers.", "rollout", 3800)];
  }
}

export type PBeat =
  | { kind: "title"; step: number; ms: number }
  | { kind: "scene"; step: number; scene: PScene; ms: number }
  | { kind: "end"; step: number; ms: number };

export function beats(out: Record<Flow, Outcome>): PBeat[] {
  const b: PBeat[] = [];
  for (const s of P_STEPS) {
    if (s.headline) b.push({ kind: "title", step: s.n, ms: plan(titleLines(s)).ms });
    for (const scene of scenesOf(s.n, out)) b.push({ kind: "scene", step: s.n, scene, ms: scene.ms });
  }
  b.push({ kind: "end", step: P_STEPS.length, ms: plan([END_LINE]).ms + 1500 });
  return b;
}

export const flowOf = (id: SceneId): Flow | null => (id.startsWith("rfq-") ? "rfq" : id.startsWith("neg-") ? "neg" : null);
