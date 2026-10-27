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
import { biggestDuplicate, modelMap, readiness } from "./steps";
import { TRAP_IDS } from "./traps";
import { ACT, HOLD, beatsOf, scene, type Action, type Beat, type PlayerStep, type Scene } from "../player";
import { STEP_WHY } from "../../stepWhy";
import { STEPS } from "../../steps";

export type RSceneId =
  | "d-industry" | "d-persona" | "d-meaning"
  | "m-areas" | "m-deck" | "m-map" | "m-review"
  | "s-systems" | "s-open" | "s-pii" | "s-age"
  | "x-run" | "x-kpis" | "x-fact" | "x-graph"
  | "h-found" | "h-evidence" | "h-resolve" | "h-conflict" | "h-week"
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
  step(2, ["🗂️ Six areas", "🃏 A review deck", "🕸️ The model map"]),
  step(3, ["🔌 Nine systems", "🔎 Look inside each one", "🛡️ PII removed first"]),
  step(4, ["📥 Extract", "📊 Ten KPIs", "🕸️ Knowledge graph"]),
  step(5, ["📈 One readiness score", "🧹 Ten traps, clustered", "🛠️ Resolve with AI or by hand"]),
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
/** What Step 4 types into the knowledge graph's search box. */
export const GRAPH_SEARCH = "Halcyon";
export const SEARCH_MS = 55;
export const typeMs = (text: string, per = TYPE_MS) => ACT + 300 + text.length * per + HOLD;

/** The numbers the captions and screens quote, worked out once (at build time, on the server). */
export interface DemoFacts {
  pii: number; texts: number; passages: number; sources: number; systems: number;
  oldest: { title: string; days: number };
  /** Links between passages and the accounts, deals and people in them (Step 2's model map). */
  links: number;
  /** The deal entered most often (Step 4's graph search). */
  dup: { name: string; times: number };
  /** New ARR this quarter under each team's definition (Step 5's conflict). */
  arr: { finance: number; sales: number };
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
  const dup = biggestDuplicate(book);
  return {
    pii: kb.pii.total, texts: kb.pii.texts, passages: kb.passages.length, sources: SOURCES.length, systems: new Set(SOURCES.map((s) => s.system)).size, oldest,
    links: modelMap(kb).relationships, dup: { name: dup.name, times: dup.times }, arr: { finance: book.arr.finance, sales: book.arr.sales },
    traps: Object.values(book.findings).filter((f) => f.found).length,
    readiness: { start: readiness(kb, book, {}, [], SOURCES).score, resolved: readiness(kb, book, all, [], SOURCES).score, learned: readiness(kb, book, all, [rule], SOURCES).score },
    accuracy: { schema: pc(before.stages.schema.accuracy), context: pc(before.stages.context.accuracy), learning: pc(after.stages.learning!.accuracy) },
    metrics: { before, after },
  };
}

/** What Step 6 is currently showing: the scores of the skill it runs, and how long its answers take to write. */
export interface Run { skill: string; name: string; generic: number; grounded: number; chars: number }

const TIMES: Record<number, string> = { 2: "twice", 3: "three times", 4: "four times" };
const sc = (id: RSceneId, action: Action, caption: string, cue?: string, min = 0): RScene => scene(id, action, caption, cue, min);

export function scenesOf(n: number, f: DemoFacts, run: Run): RScene[] {
  switch (n) {
    case 1: return [
      sc("d-industry", "click", "B2B SaaS sales: Keyline Identity's forecast week.", "industry", 3800),
      sc("d-persona", "click", "Pick who is asking: the sales manager.", "persona-manager", 3600),
      sc("d-meaning", "click", "Pick what ARR means. Finance has not approved one yet.", "meaning-arr-finance", 4200),
    ];
    case 2: return [
      sc("m-areas", "spotlight", "Six areas, filled from Keyline's revenue records.", "areas", 3800),
      sc("m-deck", "click", "Keep or set aside, card by card. Commit needs the economic buyer met.", "keep", 4400),
      sc("m-map", "point", `See how it all connects: ${f.links.toLocaleString("en-US")} links.`, "map", 4000),
      sc("m-review", "click", "One blocker: ARR has two meanings. Keep both for now, then approve.", "keep-both", 4800),
    ];
    case 3: return [
      sc("s-systems", "spotlight", `${f.systems} systems, ${f.sources} sources, each with an owner and a date.`, "systems", 4000),
      sc("s-open", "click", "Open any system to look inside. Here, the Orbitline call.", "sys-call-recorder", 4400),
      sc("s-pii", "point", `Emails, calls and Slack are scrubbed first: ${f.pii} details removed.`, "pii", 4200),
      sc("s-age", "point", `The playbook is ${f.oldest.days} days old, so it is flagged.`, "sys-wiki", 3800),
    ];
    case 4: return [
      sc("x-run", "click", "Click Extract. Every record becomes a cited fragment.", "extract", 4200),
      sc("x-kpis", "spotlight", "Ten KPIs show what was found.", "kpis", 3800),
      sc("x-fact", "spotlight", "Each fragment keeps its exact words, date and trust grade.", "fact-close", 4200),
      { ...sc("x-graph", "type", `Search the graph. ${f.dup.name} is entered ${TIMES[f.dup.times] ?? `${f.dup.times} times`}.`, "graph-search"), text: GRAPH_SEARCH, ms: typeMs(GRAPH_SEARCH, SEARCH_MS) + 2800 },
    ];
    case 5: return [
      sc("h-found", "spotlight", `The detectors find all ${f.traps} traps, grouped by kind.`, "clusters", 4200),
      sc("h-evidence", "click", "Every trap links to the passages that prove it.", "evidence-T1", 4200),
      sc("h-resolve", "click", `Resolve with AI, or choose yourself. Readiness goes from ${f.readiness.start} to ${f.readiness.resolved}.`, "resolve-all", 4800),
      sc("h-conflict", "click", `Both ARR meanings, tested on the data: $${f.arr.finance.toLocaleString("en-US")} for Finance, $${f.arr.sales.toLocaleString("en-US")} for Sales.`, "test-arr", 4800),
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
  1: ["d-industry", "d-persona", "d-meaning"], 2: ["m-areas", "m-deck", "m-map", "m-review"], 3: ["s-systems", "s-open", "s-pii", "s-age"],
  4: ["x-run", "x-kpis", "x-fact", "x-graph"], 5: ["h-found", "h-evidence", "h-resolve", "h-conflict", "h-week"],
  6: ["a-skill", "a-draft", "a-cite", "a-score", "a-gap", "a-slack", "a-voice", "a-role", "a-ask"],
  7: ["l-down", "l-approve", "l-accuracy"], 8: ["r-metrics", "r-launch"],
};
