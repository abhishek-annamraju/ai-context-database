/**
 * The /revenue-gtm-demo timeline, played like /procurement-demo: the app's eight steps on
 * Keyline Identity's forecast week. Step 6, Retrieval & answer, is the side-by-side: the same
 * request answered from CRM fields only and with the whole revenue context, then checked, shown
 * on other surfaces and viewed as a rep. Every number a caption says is worked out from the data.
 */
import { SOURCES } from "./data";
import { approve, proposeFromHint } from "./learning";
import type { LearnedRule } from "./glossary";
import type { RevenueKB } from "./kb";
import { evaluate, type Metrics } from "./metrics";
import { makeCtx } from "./offlineCompiler";
import { daysBetween } from "./rules";
import { readiness } from "./steps";
import { TRAP_IDS } from "./traps";
import { ACT, HOLD, beatsOf, scene, type Action, type Beat, type PlayerStep, type Scene } from "../player";
import { STEP_WHY } from "../../stepWhy";
import { STEPS } from "../../steps";

export type RSceneId =
  | "d-industry" | "d-persona" | "d-meaning"
  | "m-cards" | "m-rule"
  | "s-grid" | "s-pii" | "s-age"
  | "x-run" | "x-fact" | "x-graph"
  | "h-found" | "h-resolve" | "h-evidence" | "h-week"
  | "a-skill" | "a-draft" | "a-cite" | "a-score" | "a-gap" | "a-slack" | "a-voice" | "a-role" | "a-ask"
  | "l-down" | "l-approve" | "l-accuracy"
  | "r-metrics" | "r-launch";
export type RScene = Scene<RSceneId>;
export type RBeat = Beat<RScene>;

const app = (n: number) => STEPS[n - 1];
const why = (n: number) => STEP_WHY[app(n).slug];
const step = (n: number, does: string[], over: Partial<PlayerStep> = {}): PlayerStep =>
  ({ n, key: app(n).slug, title: app(n).title, short: app(n).short, emoji: why(n).emoji, badge: why(n).badge, headline: why(n).headline, does, ...over });

/** The app's eight steps under the app's own names; Step 6 is the comparison. */
export const R_STEPS: PlayerStep[] = [
  step(1, ["💼 B2B SaaS sales", "🧑‍💼 Five personas", "📖 What ARR means"]),
  step(2, ["💡 Concepts & terms", "🧩 Accounts, deals, reps", "📏 Playbook rules"]),
  step(3, ["💼 CRM", "🎙️ Calls, email & Slack", "🧾 Finance & contracts"]),
  step(4, ["📥 Every record read", "🏷️ Facts with trust grades", "🕸️ Knowledge graph"]),
  step(5, ["🧹 Ten planted traps", "🛠️ Resolve with AI or by hand", "📊 Readiness score"]),
  step(6, ["📞 Forecast call prep", "✅ Ten computed checks", "📱 Slack, email, mobile, voice"], { badge: "Generic AI vs revenue context", headline: "Same question: CRM fields only, or your whole revenue context." }),
  step(7, ["👎 Thumbs-down", "✍️ A hint becomes a rule", "📈 Accuracy measured again"]),
  step(8, ["📊 Metrics", "📣 Five surfaces", "🚦 Ready to launch"]),
];
export const ANSWER_STEP = 6;
export const END_LINE = "Same AI, same question. The only difference is revenue context.";

/** Step 6 types the request it is shown, and Step 7 the hint, this fast (ms per character). */
export const TYPE_MS = 45;
export const HINT = "ARR = finance definition";
export const HINT_MS = 60;
/** Answers write themselves this fast, starting this long after the click. */
export const CHAR_MS = 6;
export const DRAFT_DELAY = 350;
/** What the walkthrough asks as a rep in Step 6: another rep's deal. */
export const ASK = "What changed in Meridian this week?";
export const typeMs = (text: string, per = TYPE_MS) => ACT + 300 + text.length * per + HOLD;

/** The numbers the captions and screens quote, worked out once (at build time, on the server). */
export interface DemoFacts {
  pii: number; texts: number; passages: number; sources: number;
  oldest: { title: string; days: number };
  traps: number;
  readiness: { start: number; resolved: number; learned: number };
  /** Accuracy on the 24-question set, in %. */
  accuracy: { schema: number; context: number; learning: number };
  metrics: { before: Metrics; after: Metrics };
}

/** The rule Step 7 teaches: the hint, proposed and approved by its owner. */
export const learnedRule = (kb: RevenueKB): LearnedRule => approve(proposeFromHint(kb, HINT)!, "What is new ARR this quarter?", kb.data.asOf, 1);

export function demoFacts(kb: RevenueKB): DemoFacts {
  const rule = learnedRule(kb);
  const before = evaluate(kb, [], SOURCES), after = evaluate(kb, [rule], SOURCES);
  const book = makeCtx(kb).book;
  const all = Object.fromEntries(TRAP_IDS.map((id) => [id, { how: "ai" as const, choice: "playbook fix" }]));
  const oldest = SOURCES.map((s) => ({ title: s.title, days: daysBetween(s.updated, kb.data.asOf) })).sort((a, b) => b.days - a.days)[0];
  const pc = (x: number) => Math.round(x * 100);
  return {
    pii: kb.pii.total, texts: kb.pii.texts, passages: kb.passages.length, sources: SOURCES.length, oldest,
    traps: Object.values(book.findings).filter((f) => f.found).length,
    readiness: { start: readiness(kb, book, {}, [], SOURCES).score, resolved: readiness(kb, book, all, [], SOURCES).score, learned: readiness(kb, book, all, [rule], SOURCES).score },
    accuracy: { schema: pc(before.stages.schema.accuracy), context: pc(before.stages.context.accuracy), learning: pc(after.stages.learning!.accuracy) },
    metrics: { before, after },
  };
}

/** What Step 6 is currently showing: the scores of the skill it runs, and how long its answers take to write. */
export interface Run { skill: string; name: string; generic: number; grounded: number; chars: number }

const sc = (id: RSceneId, action: Action, caption: string, cue?: string, min = 0): RScene => scene(id, action, caption, cue, min);

export function scenesOf(n: number, f: DemoFacts, run: Run): RScene[] {
  switch (n) {
    case 1: return [
      sc("d-industry", "click", "B2B SaaS sales: Keyline Identity's forecast week.", "industry", 3800),
      sc("d-persona", "click", "Pick who is asking: the sales manager.", "persona-manager", 3600),
      sc("d-meaning", "click", "Pick what ARR means. Finance has not approved one yet.", "meaning-arr-finance", 4200),
    ];
    case 2: return [
      sc("m-cards", "spotlight", "Concepts, entities, rules, metrics and versions.", "catalog", 3800),
      sc("m-rule", "point", "Commit has a rule: the economic buyer must be met.", "rule-PB-02", 4000),
    ];
    case 3: return [
      sc("s-grid", "spotlight", `${f.sources} sources, each with an owner and a date.`, "sources", 3800),
      sc("s-pii", "click", `Emails, calls and Slack are scrubbed first: ${f.pii} details removed.`, "pii", 4200),
      sc("s-age", "point", `The playbook is ${f.oldest.days} days old, so it is flagged.`, "src-playbook_rules", 3800),
    ];
    case 4: return [
      sc("x-run", "click", "Click Extract. Every record becomes a cited passage.", "extract", 4200),
      sc("x-fact", "spotlight", "Each fact keeps its exact words, date and trust grade.", "fact-close", 4200),
      sc("x-graph", "point", "Reps, deals and accounts, linked. Duplicates stand out.", "graph", 4200),
    ];
    case 5: return [
      sc("h-found", "spotlight", `The detectors find all ${f.traps} traps, with evidence.`, "traps", 4400),
      sc("h-resolve", "click", `Resolve with AI, or by hand. Readiness goes from ${f.readiness.start} to ${f.readiness.resolved}.`, "resolve-all", 4800),
      sc("h-evidence", "click", "Every trap links to the passages that prove it.", "evidence-T1", 4200),
      sc("h-week", "point", "Since last week: a Commit jump with no reason, and two duplicates.", "week", 4600),
    ];
    case 6: return [
      sc("a-skill", "click", `Ask for ${run.name.toLowerCase()}, like any manager.`, `skill-${run.skill}`, 3400),
      { ...sc("a-draft", "click", "Same request. Both write it live.", "run"), ms: ACT + DRAFT_DELAY + run.chars * CHAR_MS + HOLD },
      sc("a-cite", "click", "Every line cites its source, the words and the date.", "cite", 4400),
      sc("a-score", "spotlight", `Ten checks, computed: ${run.generic}/10 against ${run.grounded}/10.`, "scores", 4400),
      sc("a-gap", "spotlight", "No usage data? It says “I don't know” and names the owner.", "gap", 4200),
      sc("a-slack", "click", "The same facts, as a Slack card.", "surface-slack", 3800),
      sc("a-voice", "click", "Or a 30-second voice brief. “I'm not sure” stays in.", "surface-voice", 4200),
      sc("a-role", "click", "A rep sees only their own deals.", "role-rep", 3800),
      { ...sc("a-ask", "type", "Another rep's deal? A polite no.", "input-ask"), text: ASK, ms: typeMs(ASK) + 2600 },
    ];
    case 7: return [
      sc("l-down", "click", "No single ARR number? Thumbs-down, and a hint.", "thumbs-down", ACT + 400 + HINT.length * HINT_MS + HOLD + 600),
      sc("l-approve", "click", "The owner approves. Now it is a rule.", "approve", 4000),
      sc("l-accuracy", "spotlight", `Accuracy: ${f.accuracy.schema}% on CRM fields, ${f.accuracy.context}% with context, ${f.accuracy.learning}% after learning.`, "accuracy", 4600),
    ];
    default: return [
      sc("r-metrics", "spotlight", `${f.traps} of ${f.traps} traps caught. Every line cites a source.`, "metrics", 4400),
      sc("r-launch", "click", `Readiness ${f.readiness.learned}. Ready to launch.`, "launch-btn", 3800),
    ];
  }
}

export const beats = (f: DemoFacts, run: Run): RBeat[] => beatsOf(R_STEPS, (n) => scenesOf(n, f, run), END_LINE);

/** The scenes of a step, in order, for screens that span several. */
export const STEP_SCENES: Record<number, RSceneId[]> = {
  1: ["d-industry", "d-persona", "d-meaning"], 2: ["m-cards", "m-rule"], 3: ["s-grid", "s-pii", "s-age"],
  4: ["x-run", "x-fact", "x-graph"], 5: ["h-found", "h-resolve", "h-evidence", "h-week"],
  6: ["a-skill", "a-draft", "a-cite", "a-score", "a-gap", "a-slack", "a-voice", "a-role", "a-ask"],
  7: ["l-down", "l-approve", "l-accuracy"], 8: ["r-metrics", "r-launch"],
};
