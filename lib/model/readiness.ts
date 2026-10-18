/**
 * Is the model ready to approve? Findings, not a score: each one says what is wrong, why it
 * matters, how severe it is and how to fix it. Blockers stop approval; warnings must be
 * acknowledged; info is just information.
 */
import { familyOf, filled, get, missingRequired, type ContextItem, type ContextModel, type EvidenceRef } from "./types";

export type Severity = "blocker" | "warning" | "info";
export interface Finding {
  id: string;
  severity: Severity;
  kind: "uncovered_question" | "open_meaning" | "no_default_scope" | "missing_definition" | "missing_owner" | "missing_attribute" | "undefined_dependency" | "no_evidence" | "stale" | "deprecated_in_use" | "broken_link";
  title: string;
  detail: string;
  itemId?: string;
  fix: string;
}
export interface QuestionCoverage { text: string; items: string[]; covered: boolean; blockedBy: string[] }
export interface Readiness { questions: QuestionCoverage[]; findings: Finding[]; counts: Record<Severity, number>; covered: number; total: number }

export function readiness(model: ContextModel, opts: { questions: string[]; evidence: Record<string, EvidenceRef[]>; extracted: boolean; now?: string }): Readiness {
  const now = opts.now ?? new Date().toISOString().slice(0, 10);
  const live = model.items.filter((i) => i.status !== "superseded");
  const byId = new Map(live.map((i) => [i.id, i]));
  const findings: Finding[] = [];
  const add = (f: Omit<Finding, "id">) => findings.push({ ...f, id: `${f.kind}:${f.itemId ?? f.title}` });

  for (const it of live) {
    const name = `"${it.name}"`;
    if (it.status === "deprecated") {
      if (it.required) add({ severity: "warning", kind: "deprecated_in_use", itemId: it.id, title: `${name} is deprecated but a question needs it`, detail: "Answers would rely on context you've retired.", fix: "Restore it or point the question at its replacement." });
      continue;
    }
    const amb = it.ambiguity;
    if (amb && amb.alternatives.length > 1 && amb.resolution === "open") {
      add({ severity: it.required ? "blocker" : "warning", kind: "open_meaning", itemId: it.id, title: `${name} has ${amb.alternatives.length} competing meanings`, detail: `${amb.question ?? "Which meaning applies?"} Until it's settled, answers that use it must ask or abstain.`, fix: "Choose a meaning, or keep each team's meaning with a default." });
    }
    if (amb?.resolution === "scoped" && !amb.defaultScope) {
      add({ severity: "warning", kind: "no_default_scope", itemId: it.id, title: `${name} has per-team meanings but no default`, detail: "Questions that don't say which team will need a clarifying question.", fix: "Pick the default team meaning." });
    }
    for (const path of missingRequired(it)) {
      if (path === "owner") {
        if (it.required || it.criticality === "critical") add({ severity: "warning", kind: "missing_owner", itemId: it.id, title: `${name} has no owner`, detail: "Nobody is accountable for keeping it right or approving changes.", fix: "Set an owner." });
      } else if (path === "meaning.definition" || path === "spec.formula" || path === "spec.statement") {
        add({ severity: it.required ? "blocker" : "info", kind: "missing_definition", itemId: it.id, title: `${name} has no ${path.split(".").pop()}`, detail: it.required ? "A question depends on it, so the AI would have to guess what it means." : "Fill it in when you can.", fix: `Write the ${path.split(".").pop()}.` });
      } else if (it.required) {
        add({ severity: "warning", kind: "missing_attribute", itemId: it.id, title: `${name} is missing ${path.split(".").pop()}`, detail: `${familyOf(it.family).singular} items should have it.`, fix: "Fill it in." });
      }
    }
    for (const dep of (it.spec?.depends_on as string[] | undefined) ?? []) {
      if (!byId.has(dep)) add({ severity: it.required ? "blocker" : "warning", kind: "undefined_dependency", itemId: it.id, title: `${name} depends on "${dep}", which isn't defined`, detail: "The calculation can't be traced to its inputs.", fix: `Add "${dep}" or change the formula's inputs.` });
    }
    const ev = opts.evidence[it.id] ?? [];
    if (it.required && !ev.length && (it.family === "concept" || it.family === "rule" || it.family === "metric")) {
      add(opts.extracted
        ? { severity: "warning", kind: "no_evidence", itemId: it.id, title: `${name} has no supporting source`, detail: "Nothing extracted so far states it, so it rests on the template and your Step 1 answers.", fix: "Add a source that states it, or mark it verified by a person." }
        : { severity: "info", kind: "no_evidence", itemId: it.id, title: `${name} has no source evidence yet`, detail: "Expected before extraction: Step 5 will attach the passages that state it.", fix: "Continue to Sources and Extraction." });
    }
    const t = it.time;
    if (t?.validUntil && t.validUntil < now) add({ severity: "warning", kind: "stale", itemId: it.id, title: `${name} expired on ${t.validUntil}`, detail: "It's past its valid-until date.", fix: "Review it and extend or retire it." });
    if (t?.lastVerified && t.reviewEveryDays && Date.parse(now) - Date.parse(t.lastVerified) > t.reviewEveryDays * 864e5) add({ severity: "warning", kind: "stale", itemId: it.id, title: `${name} is overdue for review`, detail: `Last verified ${t.lastVerified}; it should be reviewed every ${t.reviewEveryDays} days.`, fix: "Review and mark it verified." });
  }
  for (const l of model.links) {
    if (!byId.has(l.src) || !byId.has(l.dst)) add({ severity: "warning", kind: "broken_link", title: `Relationship ${l.src} ${l.kind} ${l.dst} points at a missing item`, detail: "One end was removed or never defined.", fix: "Remove the relationship or add the missing item." });
  }

  const blocking = new Set(findings.filter((f) => f.severity === "blocker" && f.itemId).map((f) => f.itemId!));
  const questions = opts.questions.map((text) => {
    const items = live.filter((i) => i.usage?.questions?.includes(text)).map((i) => i.id);
    const blockedBy = items.filter((i) => blocking.has(i));
    return { text, items, covered: items.length > 0 && blockedBy.length === 0, blockedBy };
  });
  for (const q of questions.filter((x) => !x.items.length)) {
    add({ severity: "blocker", kind: "uncovered_question", title: `Nothing in the model supports "${q.text}"`, detail: "None of its terms, fields or rules are defined, so it can't be answered reliably.", fix: "Ask Wis to add what it needs, or add the items yourself." });
  }
  const order = { blocker: 0, warning: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  const counts = { blocker: 0, warning: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  return { questions, findings, counts, covered: questions.filter((q) => q.covered).length, total: questions.length };
}

/** Plain completeness for one item: which of its family's attributes are filled. */
export const completeness = (it: ContextItem) => {
  const req = familyOf(it.family).required;
  return { filled: req.filter((p) => filled(get(it, p))).length, of: req.length };
};
