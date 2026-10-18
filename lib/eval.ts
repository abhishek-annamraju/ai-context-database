/** Execution-based evaluation: run predicted and gold SQL, compare result sets unordered (2 dp). */
import { runReadOnly } from "./db";
import { loadQuestions, type EvalQuestion } from "./content";
import { schemaOf } from "./engine/catalog";

export type Prediction = { sql: string | null; abstained?: boolean; meta?: Record<string, unknown> };
export type Predictor = (q: EvalQuestion) => Promise<Prediction>;

export interface QuestionResult {
  id: string;
  answerable: boolean;
  needs_docs: string[];
  difficulty: string;
  sql: string | null;
  abstained: boolean;
  correct: boolean;
  error?: string;
  meta?: Record<string, unknown>;
}

export interface EvalSummary {
  accuracy: number;
  answerable_correct: number;
  answerable_total: number;
  unanswerable_abstained: number;
  unanswerable_guessed: number;
  by_doc: Record<string, { correct: number; total: number }>;
  questions: QuestionResult[];
}

const normValue = (v: unknown): unknown => {
  if (typeof v === "number") return Math.round(v * 100) / 100 + 0;
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)) return Math.round(Number(v) * 100) / 100 + 0;
  if (v instanceof Date) return v.toISOString();
  return v ?? null;
};

export function normalize(rows: unknown[][]): string[] {
  return rows.map((r) => JSON.stringify(r.map(normValue))).sort();
}

export function sameResult(a: unknown[][], b: unknown[][]): boolean {
  const x = normalize(a), y = normalize(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

const goldCache = new Map<string, unknown[][]>();
export async function goldRows(q: EvalQuestion): Promise<unknown[][]> {
  if (!q.gold_sql) return [];
  const k = `${q.domain}:${q.id}`;
  if (!goldCache.has(k)) goldCache.set(k, (await runReadOnly(q.gold_sql, 8000, schemaOf(q.domain))).rows);
  return goldCache.get(k)!;
}

export async function judge(q: EvalQuestion, p: Prediction): Promise<QuestionResult> {
  const base = { id: q.id, answerable: q.answerable, needs_docs: q.needs_docs, difficulty: q.difficulty, sql: p.sql, meta: p.meta };
  const abstained = p.sql === null;
  if (!q.answerable) return { ...base, abstained, correct: abstained };
  if (abstained) return { ...base, abstained, correct: false };
  try {
    const got = await runReadOnly(p.sql!, 8000, schemaOf(q.domain));
    return { ...base, abstained, correct: sameResult(got.rows, await goldRows(q)) };
  } catch (e) {
    return { ...base, abstained, correct: false, error: String((e as Error).message).split("\n")[0] };
  }
}

export async function evaluate(predict: Predictor, questions: EvalQuestion[] = loadQuestions()): Promise<EvalSummary> {
  const results: QuestionResult[] = [];
  for (const q of questions) {
    let p: Prediction;
    try {
      p = await predict(q);
    } catch (e) {
      results.push({ id: q.id, answerable: q.answerable, needs_docs: q.needs_docs, difficulty: q.difficulty, sql: null, abstained: false, correct: false, error: `predictor: ${(e as Error).message}` });
      continue;
    }
    results.push(await judge(q, p));
  }
  return summarize(results);
}

export function summarize(results: QuestionResult[]): EvalSummary {
  const ans = results.filter((r) => r.answerable);
  const un = results.filter((r) => !r.answerable);
  const by_doc: Record<string, { correct: number; total: number }> = {};
  for (const r of ans) {
    for (const d of r.needs_docs.length ? r.needs_docs : ["schema"]) {
      by_doc[d] ??= { correct: 0, total: 0 };
      by_doc[d].total++;
      if (r.correct) by_doc[d].correct++;
    }
  }
  const correct = ans.filter((r) => r.correct).length;
  return {
    accuracy: ans.length ? Math.round((correct / ans.length) * 10000) / 10000 : 0,
    answerable_correct: correct,
    answerable_total: ans.length,
    unanswerable_abstained: un.filter((r) => r.abstained).length,
    unanswerable_guessed: un.filter((r) => !r.abstained).length,
    by_doc,
    questions: results,
  };
}

export const goldPredictor: Predictor = async (q) => ({ sql: q.gold_sql });
export const naivePredictor: Predictor = async (q) => ({ sql: q.naive_sql });
