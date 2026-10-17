/**
 * Step 9 proof - the accuracy ladder. Each rung rebuilds the context database from a
 * growing set of documents (in memory), answers the whole eval set through the real
 * pipeline (route -> retrieve -> answer) and scores it by execution. The last rung
 * applies up to 10 corrections through the feedback loop, using hints a human would
 * give ("should be N rows").
 */
import { loadQuestions, readDoc, type EvalQuestion } from "../content";
import { goldRows, judge, summarize, type EvalSummary } from "../eval";
import { answer } from "./answer";
import type { Catalog } from "./catalog";
import { extractOffline } from "./extract";
import { buildVariants, matchesHint, propose, scoreVariants, type Hint } from "./learn";
import { retrieve } from "./retrieve";
import { route } from "./router";
import { memoryFromExtraction, type Memory } from "./store";
import type { ConflictResolution, Fragment } from "./types";

export const RESOLUTION: ConflictResolution = { key: "metric.cost_per_foot", mode: "branch", default_scope: "finance" };

export interface Rung { name: string; docs: string[]; resolved: boolean; learning?: boolean }

export const RUNGS: Rung[] = (() => {
  const order = ["glossary", "reporting_standard", "npt_manual", "sensor_guide", "finance_memo", "ops_memo"];
  const rungs: Rung[] = [{ name: "Schema only", docs: [], resolved: false }];
  const label: Record<string, string> = { glossary: "+ Glossary", reporting_standard: "+ Reporting standard", npt_manual: "+ NPT manual", sensor_guide: "+ Sensor guide", finance_memo: "+ Finance memo", ops_memo: "+ Ops memo (conflict)" };
  order.forEach((d, i) => rungs.push({ name: label[d], docs: order.slice(0, i + 1), resolved: false }));
  rungs.push({ name: "Conflict resolved", docs: order, resolved: true });
  rungs.push({ name: "+ Wiki / Slack", docs: [...order, "wiki"], resolved: true });
  rungs.push({ name: "+ Well plans", docs: [...order, "wiki", "well_plans"], resolved: true });
  rungs.push({ name: "+ Learning (feedback)", docs: [...order, "wiki", "well_plans"], resolved: true, learning: true });
  return rungs;
})();

export interface LadderResult {
  rungs: { name: string; accuracy: number; correct: number; total: number; abstained_unanswerable: number; guessed_unanswerable: number; fragments: number }[];
  heatmap: { question: string; id: string; fixedBy: string | null; perRung: boolean[] }[];
  corrections: { question: string; hint: string; kind: string; fixed: boolean }[];
  learningExperiment: { from: string; before: number; after: number; total: number; corrections: { question: string; hint: string; kind: string; fixed: boolean }[] };
  tokens: { lean: number; original: number; sentAvg: number; everythingAvg: number };
  generated_at: string;
}

/** The hint a person would give: how many rows, and roughly what values. */
export async function hintFor(q: EvalQuestion): Promise<Hint> {
  const rows = await goldRows(q);
  const nums = rows.flat().filter((x): x is number => typeof x === "number");
  const r2 = (n: number) => Math.round(n * 100) / 100;
  if (rows.length === 1 && nums.length === 1) return { value: nums[0], text: `should be about ${r2(nums[0])}` };
  const h: Hint = { rows: rows.length, text: `should be ${rows.length} rows` };
  if (nums.length) {
    h.min = Math.min(...nums);
    h.max = Math.max(...nums);
    h.text += `, values ${r2(h.min)}–${r2(h.max)}`;
  }
  return h;
}

async function scoreRung(mem: Memory, cat: Catalog, questions: EvalQuestion[]) {
  const results = [];
  for (const q of questions) {
    const a = await answer({ question: q.question, memory: mem, catalog: cat, execute: false });
    results.push(await judge(q, { sql: a.status === "answered" ? a.sql : null }));
  }
  return summarize(results);
}

/** Apply up to `max` corrections to wrong answers, approving each learned rule. */
export async function applyCorrections(mem: Memory, cat: Catalog, questions: EvalQuestion[], wrongIds: string[], max = 10) {
  const log: LadderResult["corrections"] = [];
  for (const id of wrongIds) {
    if (log.length >= max) break;
    const q = questions.find((x) => x.id === id)!;
    if (!q.answerable) continue;
    // An earlier correction may already have fixed this one.
    const now = await answer({ question: q.question, memory: mem, catalog: cat, execute: false });
    if ((await judge(q, { sql: now.status === "answered" ? now.sql : null })).correct) continue;
    const hint = await hintFor(q);
    const r = retrieve(q.question, mem, route(q.question));
    const byId = new Map(mem.fragments.map((f) => [f.id, f]));
    const lit = r.lit.map((l) => byId.get(l.id)!).filter(Boolean);
    const variants = await scoreVariants(buildVariants(q.question, lit, mem, cat, null), hint);
    const p = propose(q.question, variants, mem, null, "ladder");
    let fixed = false;
    if (p.fragment) {
      const f: Fragment = { ...p.fragment, status: "active" };
      mem.fragments = [...mem.fragments.filter((g) => g.id !== f.id), f];
      mem.links.push(...p.links);
      if (p.kind === "branch" && !mem.resolutions.some((x) => x.key === f.key)) mem.resolutions.push({ key: f.key!, mode: "branch", default_scope: null });
      fixed = !!p.variant && matchesHint(p.variant.rows ?? [], hint);
    }
    log.push({ question: q.question, hint: hint.text, kind: p.kind, fixed });
  }
  return log;
}

export async function runLadder(cat: Catalog): Promise<LadderResult> {
  const questions = loadQuestions();
  const rungs: LadderResult["rungs"] = [];
  const correctness: Record<string, boolean[]> = Object.fromEntries(questions.map((q) => [q.id, []]));
  let last: EvalSummary | null = null;
  let mem: Memory | null = null;
  let corrections: LadderResult["corrections"] = [];
  let leanTok = 0, origTok = 0;
  for (const rung of RUNGS) {
    if (rung.learning && mem && last) {
      const wrong = last.questions.filter((r) => r.answerable && !r.correct).map((r) => r.id);
      corrections = await applyCorrections(mem, cat, questions, wrong);
    } else {
      const ex = extractOffline(rung.docs, { idPrefix: "ladder" });
      mem = memoryFromExtraction(ex, rung.resolved ? [RESOLUTION] : []);
      leanTok = ex.fragments.reduce((s, f) => s + Math.ceil((f.use_lean ? f.lean_text : f.original_text).length / 4), 0);
      origTok = ex.fragments.reduce((s, f) => s + Math.ceil(f.original_text.length / 4), 0);
    }
    const s = await scoreRung(mem!, cat, questions);
    last = s;
    rungs.push({ name: rung.name, accuracy: s.accuracy, correct: s.answerable_correct, total: s.answerable_total, abstained_unanswerable: s.unanswerable_abstained, guessed_unanswerable: s.unanswerable_guessed, fragments: mem!.fragments.length });
    for (const r of s.questions) correctness[r.id].push(r.correct);
  }
  // Accuracy before vs after 10 corrections, starting from a thin context (glossary only).
  const thin = memoryFromExtraction(extractOffline(RUNGS[1].docs, { idPrefix: "exp" }));
  const before = await scoreRung(thin, cat, questions);
  const expCorrections = await applyCorrections(thin, cat, questions, before.questions.filter((r) => r.answerable && !r.correct).map((r) => r.id), 10);
  const after = await scoreRung(thin, cat, questions);
  const learningExperiment = { from: RUNGS[1].name, before: before.answerable_correct, after: after.answerable_correct, total: before.answerable_total, corrections: expCorrections };

  let sent = 0, everything = 0;
  const allDocsTokens = RUNGS[RUNGS.length - 1].docs.reduce((s, d) => s + Math.ceil(readDoc("drilling", d).length / 4), 0);
  for (const q of questions) {
    const r = retrieve(q.question, mem!, route(q.question), { everythingTokens: allDocsTokens });
    sent += r.tokensSent;
    everything += r.tokensEverything;
  }
  const heatmap = questions.map((q) => {
    const per = correctness[q.id];
    let fixedBy: string | null = null;
    for (let i = per.length - 1; i >= 0; i--) {
      if (per[i] && (i === 0 || !per[i - 1])) {
        fixedBy = RUNGS[i].name;
        break;
      }
    }
    return { question: q.question, id: q.id, fixedBy: per[0] ? "Schema only" : fixedBy, perRung: per };
  });
  return {
    rungs, heatmap, corrections, learningExperiment,
    tokens: { lean: leanTok, original: origTok, sentAvg: Math.round(sent / questions.length), everythingAvg: Math.round(everything / questions.length) },
    generated_at: new Date().toISOString(),
  };
}
