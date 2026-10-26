/**
 * The metrics panel, all computed from the answers and the data: accuracy over the 24-question set
 * at three stages (CRM fields only, full context, after learning), traps caught, the reconciled
 * forecast against CRM, money at risk, citation coverage, abstentions, tokens and source age.
 */
import type { Answer } from "./answer";
import type { LearnedRule } from "./glossary";
import type { RevenueKB } from "./kb";
import { answer, makeCtx } from "./offlineCompiler";
import { ABSTAIN_CASES, QUESTIONS, grade, type Grade } from "./questions";
import { daysBetween } from "./rules";
import { SKILLS, runSkill } from "./skills";
import { score } from "./checks";
import type { SourceMeta } from "./types";

export interface Stage { label: string; correct: number; abstained: number; wrong: number; total: number; accuracy: number; grades: Record<string, Grade> }
export interface Metrics {
  stages: { schema: Stage; context: Stage; learning: Stage | null };
  traps: { caught: number; total: number };
  forecast: { crm: number; reconciled: number; delta: number; pct: number };
  atRisk: number;
  citations: { lines: number; cited: number; pct: number };
  abstentions: { correct: number; total: number; answeredAfterRule: number };
  tokens: { grounded: number; naive: number; generic: number };
  oldest: { source: string; days: number };
  skills: { id: string; generic: number; grounded: number }[];
  /** Illustrative only: minutes of manual cross-checking the traps would take. */
  illustrative: { minutesPerIssue: number; hours: number };
}

function stage(label: string, answers: Answer[]): Stage {
  const grades = Object.fromEntries(QUESTIONS.map((q, i) => [q.id, grade(q, answers[i])])) as Record<string, Grade>;
  const n = (g: Grade) => Object.values(grades).filter((x) => x === g).length;
  return { label, correct: n("correct"), abstained: n("abstained"), wrong: n("wrong"), total: QUESTIONS.length, accuracy: n("correct") / QUESTIONS.length, grades };
}

const validCite = (kb: RevenueKB, a: Answer) => a.lines.filter((l) => l.cites.length && l.cites.every((c) => kb.byId.get(c.passage)?.text.includes(c.quote.replace(/…$/, "")))).length;

export function evaluate(base: RevenueKB, rules: LearnedRule[], sources: SourceMeta[]): Metrics {
  const plain = makeCtx(base, []), learned = rules.length ? makeCtx(base, rules) : null;
  const generic = QUESTIONS.map((q) => answer(plain, q.id, "generic"));
  const grounded = QUESTIONS.map((q) => answer(plain, q.id, "grounded"));
  const after = learned ? QUESTIONS.map((q) => answer(learned, q.id, "grounded")) : null;
  const x = learned ?? plain, now = after ?? grounded;
  const skills = SKILLS.map((s) => ({ id: s.id, generic: score(x.kb, rules, runSkill(x, s.id, "generic")).score, grounded: score(x.kb, rules, runSkill(x, s.id, "grounded")).score }));
  const all = [...now, ...SKILLS.map((s) => runSkill(x, s.id, "grounded"))];
  const lines = all.reduce((n, a) => n + a.lines.length, 0), cited = all.reduce((n, a) => n + validCite(x.kb, a), 0);
  // The "I don't know" cases: each must abstain and name the owner, unless a rule now answers it.
  const cases = ABSTAIN_CASES.map((q) => ({ q, a: now[QUESTIONS.indexOf(q)] }));
  const stillOpen = cases.filter(({ q }) => q.gold.abstain || x.book.arr.approved === null);
  const correct = stillOpen.filter(({ q, a }) => (q.gold.abstain ? grade(q, a) === "correct" : a.abstentions.some((k) => k.topic === "arr-definition" && k.owner)));
  const avg = (xs: number[]) => Math.round(xs.reduce((n, v) => n + v, 0) / (xs.length || 1));
  const oldest = sources.map((s) => ({ source: s.title, days: daysBetween(s.updated, base.data.asOf) })).sort((a, b) => b.days - a.days)[0];
  const crmCommit = x.crm.commit.total, rec = x.book.commit;
  const caught = Object.values(x.book.findings).filter((f) => f.found).length;
  return {
    stages: { schema: stage("CRM fields only", generic), context: stage("With context", grounded), learning: after ? stage("After learning", after) : null },
    traps: { caught, total: Object.keys(x.book.findings).length },
    forecast: { crm: crmCommit, reconciled: rec, delta: crmCommit - rec, pct: (crmCommit - rec) / crmCommit },
    atRisk: x.book.atRisk,
    citations: { lines, cited, pct: cited / (lines || 1) },
    abstentions: { correct: correct.length, total: stillOpen.length, answeredAfterRule: cases.length - stillOpen.length },
    tokens: { grounded: avg(now.map((a) => a.tokens.sent)), naive: avg(now.map((a) => a.tokens.everything)), generic: avg(generic.map((a) => a.tokens.sent)) },
    oldest,
    skills,
    illustrative: { minutesPerIssue: 20, hours: Math.round((caught * 20) / 6) / 10 },
  };
}
