/**
 * Step 5 - how ready the context database is to answer questions. One score built from six
 * parts a person can act on, each with its own weight, its evidence and where to fix it:
 * the questions it covers, the data and extraction issues resolved, the conflicts settled,
 * the tables it explains, the health of the extracted knowledge, and an approved version.
 */
export type ReadyTab = "resolve" | "health";
export interface ReadyPart {
  id: "questions" | "issues" | "conflicts" | "coverage" | "knowledge" | "approved";
  label: string;
  /** 0..1 */
  score: number;
  weight: number;
  detail: string;
  action: { label: string; tab?: ReadyTab; href?: string };
}
export interface ContextReadiness {
  /** 0..100 */
  score: number;
  level: "ready" | "almost" | "not_ready";
  label: string;
  parts: ReadyPart[];
  /** What holds it back most, largest gap first. */
  next: ReadyPart[];
  /** Why it can't be called ready yet, even with a high score. */
  blockers: string[];
}

export interface ReadyInput {
  questions: { total: number; covered: number };
  /** Blocking findings in the context database itself (Step 2). */
  modelBlockers: number;
  approved: boolean;
  issues: { severity: "high" | "medium" | "low"; resolved: boolean }[];
  conflicts: { open: number; settled: number };
  tables: { total: number; explained: number };
  knowledge: { active: number; flagged: number };
  extracted: boolean;
}

const SEV = { high: 3, medium: 2, low: 1 };
const n = (x: number, one: string, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;

export function contextReadiness(x: ReadyInput): ContextReadiness {
  const weighted = x.issues.reduce((a, i) => a + SEV[i.severity], 0);
  const resolvedW = x.issues.filter((i) => i.resolved).reduce((a, i) => a + SEV[i.severity], 0);
  const resolved = x.issues.filter((i) => i.resolved).length;
  const conflicts = x.conflicts.open + x.conflicts.settled;
  const parts: ReadyPart[] = [
    {
      id: "questions", label: "Your questions covered", weight: 30,
      score: x.questions.total ? x.questions.covered / x.questions.total : 0,
      detail: x.questions.total ? `${x.questions.covered} of ${n(x.questions.total, "question")} from Step 1 have what they need in the context database.` : "No questions chosen in Step 1 yet.",
      action: { label: "Fill the gaps in the context database", href: "/steps/model" },
    },
    {
      id: "issues", label: "Issues resolved", weight: 25,
      score: weighted ? resolvedW / weighted : 1,
      detail: x.issues.length ? `${resolved} of ${n(x.issues.length, "issue")} resolved; high-severity issues count most.` : "No issues found.",
      action: { label: "Resolve issues", tab: "resolve" },
    },
    {
      id: "conflicts", label: "Conflicting definitions settled", weight: 15,
      score: conflicts ? x.conflicts.settled / conflicts : 1,
      detail: conflicts ? `${x.conflicts.settled} of ${n(conflicts, "conflict")} settled. Each was tested by running both definitions on your data.` : "No definitions disagree on your data.",
      action: { label: "Settle conflicts", tab: "health" },
    },
    {
      id: "coverage", label: "Tables explained", weight: 10,
      score: x.tables.total ? x.tables.explained / x.tables.total : 0,
      detail: x.tables.total ? `${x.tables.explained} of ${n(x.tables.total, "table")} have extracted knowledge about them; the rest rest on the schema alone.` : "No tables connected.",
      action: { label: "See tables with no context", tab: "health" },
    },
    {
      id: "knowledge", label: "Knowledge in good shape", weight: 10,
      score: x.extracted && x.knowledge.active ? 1 - x.knowledge.flagged / x.knowledge.active : 0,
      detail: !x.extracted ? "Nothing extracted yet (Step 4)." : `${x.knowledge.active - x.knowledge.flagged} of ${n(x.knowledge.active, "piece")} need nothing: not too long, linked, current and reviewed.`,
      action: { label: "Check knowledge health", tab: "health" },
    },
    {
      id: "approved", label: "Context database approved", weight: 10,
      score: (x.approved ? 0.5 : 0) + (x.modelBlockers ? 0 : 0.5),
      detail: `${x.approved ? "An approved version exists" : "No version approved yet"}${x.modelBlockers ? `; ${n(x.modelBlockers, "blocker")} to fix first` : "; nothing blocks approval"}.`,
      action: { label: x.approved ? "Review the context database" : "Approve it in Step 2", href: "/steps/model" },
    },
  ];
  const total = parts.reduce((a, p) => a + p.weight, 0);
  const score = Math.round((parts.reduce((a, p) => a + p.score * p.weight, 0) / total) * 100);
  const blockers = [
    x.conflicts.open ? `${n(x.conflicts.open, "conflicting definition")} still open` : "",
    x.issues.some((i) => i.severity === "high" && !i.resolved) ? `${n(x.issues.filter((i) => i.severity === "high" && !i.resolved).length, "high-severity issue")} unresolved` : "",
    !x.extracted ? "nothing extracted yet" : "",
  ].filter(Boolean);
  // A high score with an open conflict or a high-severity issue would still give wrong answers.
  const level = score >= 85 && !blockers.length ? "ready" : score >= 60 ? "almost" : "not_ready";
  const label = { ready: "Ready to answer", almost: "Almost ready", not_ready: "Not ready yet" }[level];
  const next = parts.filter((p) => p.score < 1).sort((a, b) => b.weight * (1 - b.score) - a.weight * (1 - a.score)).slice(0, 3);
  return { score, level, label, parts, next, blockers };
}
