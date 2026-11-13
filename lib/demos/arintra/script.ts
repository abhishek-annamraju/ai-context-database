/**
 * The /arintra-demo timeline, played on the shared demo player (components/demo-player): 8 steps from
 * five raw sources to a coded, explained, confidence-gated visit and a context layer that keeps
 * learning. Every number a caption says comes from the model (model.ts), which is worked out from the
 * synthetic files.
 */
import { beatsOf, scene, type Action, type Beat, type PlayerStep, type Scene } from "../player";
import type { Model } from "./model";
import { day } from "./types";

export type ASceneId =
  | "i-without" | "i-with" | "i-how"
  | "src-cards" | "src-load" | "src-status"
  | "phi-raw" | "phi-clean" | "phi-dates" | "phi-residual" | "phi-approve"
  | "k-pipeline" | "k-patterns" | "k-conflict" | "k-approve" | "k-cards"
  | "u-a" | "u-b" | "u-c" | "u-history"
  | "c-generic" | "c-context" | "c-audit" | "c-hf"
  | "g-queue" | "g-slider" | "g-coder"
  | "f-edit" | "f-denial" | "f-appeal" | "f-doctor" | "f-guard" | "f-replay"
  | "z-takeaways" | "z-counts";
export type AScene = Scene<ASceneId>;

const st = (n: number, title: string, short: string, emoji: string, badge: string, headline: string, does: string[]): PlayerStep => ({ n, key: `a${n}`, title, short, emoji, badge, headline, does });

export const A_STEPS: PlayerStep[] = [
  st(0, "Without vs with context", "Why context", "⚖️", "The idea in one picture", "Same AI coder, same note. One has no context; one has the hospital's own.", ["❌ Code book only", "✅ Hospital and payer context", "🛠️ How it's built"]),
  st(1, "Connect the 5 data sources", "Sources", "🔌", "Connect", "Five sources from one hospital and one payer.", ["🏥 EHR records", "🧾 Claims and denials", "📜 Payer and CMS rules"]),
  st(2, "Remove patient identity first", "De-identify", "🛡️", "PHI removal", "Patient identity is removed before anything is learned.", ["🔴 Find identifiers", "🔁 Second pass", "✅ Human approval"]),
  st(3, "Turn data into knowledge", "Knowledge", "🧠", "AI suggests, human approves", "Raw rows become rules with evidence.", ["🧹 Clean and classify", "🔗 Link evidence", "⚖️ Resolve conflicts"]),
  st(4, "Keep the context current", "Updates", "🔄", "Versioned updates", "Code sets and payer rules change. Rules keep their history.", ["📅 Effective dates", "🎯 Impact check", "✍️ Sign-off"]),
  st(5, "Code Ravi's visit", "Code the visit", "🩺", "Generic AI vs AI with context", "Same note. One coder knows this hospital and this payer.", ["⚠️ Denial risks", "🎯 Specific codes", "🔍 Audit trail"]),
  st(6, "Confidence gate", "Confidence gate", "🚦", "Human in the loop", "Easy charts go out. Hard charts go to a coder.", ["📊 Confidence", "🎚️ Threshold", "🧑‍💻 Coder review"]),
  st(7, "Feedback loops", "Feedback", "🔁", "Keeps learning, safely", "Edits, denials, appeals and doctor answers flow back.", ["🛡️ De-identified first", "🚧 Guardrails", "🔁 Replay"]),
  st(8, "Summary", "Summary", "✅", "What it adds up to", "Safe, specific, explainable, current, still learning.", ["🛡️ Safe", "🔍 Explainable", "📈 Learning"]),
];
export const KEY_STEP = 5;
export const END_LINE = "How a Hospital's Own Knowledge Makes AI Coding Safe and Accurate";

const sc = (id: ASceneId, action: Action, caption: string, cue?: string, min = 0): AScene => scene(id, action, caption, cue, min);

export function scenesOf(n: number, m: Model): AScene[] {
  const f = m.facts, noteIds = m.deid.note.spans.filter((x) => x.pass === 1).length, p = m.pipeline;
  const B = m.updates.find((u) => u.id === "B")!, ib = m.impacts.find((i) => i.id === "B")!;
  const g = m.generic.filter((c) => c.flag?.level === "risk").length;
  switch (n) {
    case 0: return [
      sc("i-without", "spotlight", `Without context: the AI coder sees only the note and a code book. ${g} codes carry denial risk.`, "lane-without", 5200),
      sc("i-with", "spotlight", "With context: the same coder also reads this hospital's and this payer's approved rules.", "lane-with", 5200),
      sc("i-how", "point", "How it's done: seven steps, from raw sources to a coder that keeps learning.", "how", 4600),
    ];
    case 1: return [
      sc("src-cards", "spotlight", "Five sources from Lakeview Regional Health. All synthetic.", "sources", 3800),
      sc("src-load", "click", "Load them one at a time. Every source arrives raw.", "load-ehr", 5200),
      sc("src-status", "point", "Each card: what it holds, how many records, when it changed, its status.", "status-ehr", 4400),
    ];
    case 2: return [
      sc("phi-raw", "spotlight", `Before anything is learned: ${noteIds} identifiers in Ravi's note alone.`, "raw", 4400),
      sc("phi-clean", "point", "Each one becomes a token. Clinicians get a stable code.", "clean", 4000),
      sc("phi-dates", "point", "Dates: the visit month is kept for the code set. Other dates become day counts.", "dates", 4600),
      sc("phi-residual", "click", "A second pass catches what slipped through: per wife Anita.", "residual", 4400),
      sc("phi-approve", "click", `A reviewer approves. ${f.identifiers} identifiers removed across all sources.`, "approve-phi", 4400),
    ];
    case 3: return [
      sc("k-pipeline", "spotlight", `Clean and classify: ${p.counts.items} records in, ${p.counts.items - p.counts.removed} kept.`, "pipeline", 4400),
      sc("k-patterns", "point", `AI suggests ${f.suggested} patterns. Each links to its source rows.`, "patterns", 4400),
      sc("k-conflict", "click", "Hospital policy and Summit disagree on -25. The payer contract wins. A human confirms.", "conflict", 5000),
      sc("k-approve", "click", "Approve, edit or reject. Only approved rules go live.", "approve-cards", 4400),
      sc("k-cards", "spotlight", `${f.live} knowledge cards live, each with scope, version and evidence.`, "cards", 4400),
    ];
    case 4: return [
      sc("u-a", "click", "Simulated update: Code set 2027. One code revised, one diagnosis needs more detail.", "update-A", 5000),
      sc("u-b", "click", `Summit changes -25 from ${day(B.effective)}. ${ib.newVersion.length} queued chart uses the new rule.`, "update-B", 5000),
      sc("u-c", "click", "The coding lead narrows when to query doctors.", "update-C", 4200),
      sc("u-history", "point", "Old rule for earlier dates of service, new rule after. Every version is kept.", "history", 4800),
    ];
    case 5: return [
      sc("c-generic", "spotlight", `Generic AI: ${f.risks} denial risks, each matching past denials.`, "generic", 4600),
      sc("c-context", "spotlight", "With context: specific codes, laterality, and -25 checked against Summit's rule.", "context", 4800),
      sc("c-audit", "click", "Click any code: the sentence, the rule version and the evidence behind it.", "code-c-25", 5200),
      sc("c-hf", "click", "Heart failure type is missing. It doesn't guess: it asks Dr. Meera.", "code-c-hf", 4600),
    ];
    case 6: return [
      sc("g-queue", "spotlight", "Six charts. Each gets a confidence and a route.", "queue", 4200),
      sc("g-slider", "click", "Higher threshold: safer, more coder work. Lower: faster, more denial risk.", "threshold", 6200),
      sc("g-coder", "click", "A coder approves, edits or rejects, with a reason.", "coder-view", 4600),
    ];
    case 7: return [
      sc("f-edit", "click", "A coder lowers 99214 to 99213. De-identified first, then it strengthens a rule.", "fb-F1", 4800),
      sc("f-denial", "click", "A new -25 denial arrives and adds evidence.", "fb-F2", 4000),
      sc("f-appeal", "click", "A won appeal is stored with its argument, ready for the next denial.", "fb-F3", 4400),
      sc("f-doctor", "click", "Dr. Meera answers: chronic diastolic. Her pattern is stored.", "fb-F4", 4400),
      sc("f-guard", "spotlight", "Guardrails: one-offs wait, payer conflicts are blocked, upcoding is flagged.", "guardrails", 5000),
      sc("f-replay", "point", "Re-run Ravi's chart: heart failure coded, and no coder needed.", "replay", 4600),
    ];
    default: return [
      sc("z-takeaways", "spotlight", "Safe, specific, explainable, current, and still learning.", "takeaways", 4400),
      sc("z-counts", "point", `${f.identifiers} identifiers removed. ${f.live} rules live. ${f.updated} rules updated. ${f.learned} feedback items learned.`, "counts", 5200),
    ];
  }
}

export const beats = (m: Model): Beat<AScene>[] => beatsOf(A_STEPS, (n) => scenesOf(n, m), END_LINE);

export const STEP_SCENES: Record<number, ASceneId[]> = {
  0: ["i-without", "i-with", "i-how"],
  1: ["src-cards", "src-load", "src-status"],
  2: ["phi-raw", "phi-clean", "phi-dates", "phi-residual", "phi-approve"],
  3: ["k-pipeline", "k-patterns", "k-conflict", "k-approve", "k-cards"],
  4: ["u-a", "u-b", "u-c", "u-history"],
  5: ["c-generic", "c-context", "c-audit", "c-hf"],
  6: ["g-queue", "g-slider", "g-coder"],
  7: ["f-edit", "f-denial", "f-appeal", "f-doctor", "f-guard", "f-replay"],
  8: ["z-takeaways", "z-counts"],
};
