/**
 * Feedback loops: coder edits, denials, won appeals and doctor answers flow back into the context
 * layer, de-identified first. Guardrails decide what may change a card: a one-off waits until it
 * repeats (3 signals) or a lead approves; anything that conflicts with a payer or CMS rule is blocked;
 * a stream of edits that only ever raises codes is flagged for compliance review.
 */
import { deidText, newContext, type PhiType } from "./deid";
import type { Card } from "./pipeline";
import type { FeedbackItem, Guardrail, RawData } from "./types";

export const SIGNALS_NEEDED = 3;

export function learn(raw: RawData, cards: Card[]) {
  const ctx = newContext(raw);
  const evidence = (key: string, re: RegExp) => (cards.find((c) => c.key === key)?.evidence ?? []).filter((e) => re.test(e.id)).length;
  const answers = raw.cdi.map((c) => c.answer);
  const items = raw.feedback.items.map((f: FeedbackItem) => {
    const d = deidText(f.raw, ctx);
    let before = 0, after = 0, detail = "";
    if (f.card === "em-downgrade") { before = evidence("em-downgrade", /^WL/); after = before + 1; detail = `${after} coder edits now support this rule.`; }
    if (f.card === "summit-25") { before = evidence("summit-25", /^CLM/); after = before + 1; detail = `${after} Summit denials now support this rule.`; }
    if (f.card === "appeal-25") { before = 0; after = 2; detail = "Stored with its evidence: the separate-problem sentence and Summit policy 4.2. Reused when the next -25 denial arrives."; }
    if (f.card === "meera-hf-answers") {
      const all = [...answers, "Chronic diastolic heart failure."];
      before = answers.filter((a) => /diastolic/i.test(a)).length; after = all.filter((a) => /diastolic/i.test(a)).length;
      detail = `Dr. Meera answered "chronic diastolic" ${after} of ${all.length} times. The next query is pre-filled with it; heart failure is still never coded without her answer.`;
    }
    const signals = Math.max(after, 1);
    return { ...f, clean: d.cleanApproved, spans: d.spans, removed: Object.values(d.counts).reduce((n, x) => n + (x ?? 0), 0), counts: d.counts as Partial<Record<PhiType, number>>,
      before, after, detail, signals, passes: signals >= SIGNALS_NEEDED || f.kind === "appeal_won" || f.kind === "doctor_answer",
      gate: f.kind === "appeal_won" ? "Lead approval (an appeal is a single, verified outcome)" : f.kind === "doctor_answer" ? "The doctor's own signed answer" : `${signals} signals (${SIGNALS_NEEDED} needed)` };
  });
  const guards = raw.feedback.guardrails.map((g: Guardrail) => {
    if (g.kind === "one_off") return { ...g, verdict: `Held: ${g.signals} of ${g.needed} signals. It becomes a rule only if it repeats, or a lead approves.` };
    if (g.kind === "conflict") {
      const c = cards.find((x) => x.key === g.conflictsWith);
      return { ...g, verdict: `Blocked: conflicts with "${c?.title}" (${c?.type}). ${c && c.rank <= 2 ? "Payer and CMS rules outrank feedback." : ""}`.trim() };
    }
    const up = (g.edits ?? []).every((e) => e === "up") && (g.edits ?? []).length >= 4;
    return { ...g, verdict: up ? `Flagged for compliance review: ${g.edits!.length} of ${g.edits!.length} edits raised the code. Not learned.` : "No pattern." };
  });
  return { items, guards, learned: items.filter((i) => i.passes).length };
}

/** The new and changed cards after the approved feedback. */
export function cardsAfterFeedback(cards: Card[]): Card[] {
  const out = cards.map((c) => ({ ...c, evidence: [...c.evidence], versions: [...c.versions] }));
  const add = (key: string, id: string, text: string) => out.find((c) => c.key === key)?.evidence.push({ id, source: key === "summit-25" ? "billing" : "coders", text });
  add("em-downgrade", "F1", "Coder edit: 99214 to 99213, only hypertension addressed");
  add("summit-25", "F2", "New 835 denial: -25 not supported (CO-4)");
  out.push({
    key: "appeal-25", title: "Appeal template: Summit -25 denials", type: "Denial pattern", scope: { payer: "Summit Health Plan", specialty: "Outpatient primary care" }, rank: 4, owner: "Revenue integrity lead", status: "Live",
    evidence: [{ id: "AP-1", source: "billing", text: "Won: the plan documents a separate problem with its own diagnosis" }, { id: "F3", source: "billing", text: "Appeal outcome stored" }],
    versions: [{ v: "v1", effective: "2026-11-12", text: "When Summit denies -25, appeal with the sentence that shows the separate problem, its own diagnosis, and Summit policy 4.2.", why: "Appeal AP-1 won" }],
  });
  out.push({
    key: "meera-hf-answers", title: "Dr. Meera's usual heart failure answer", type: "Doctor pattern", scope: { clinician: "Dr. Meera Rao", specialty: "Outpatient primary care" }, rank: 4, owner: "CDI lead", status: "Live",
    evidence: [{ id: "CDI-01", source: "ehr", text: "Chronic diastolic" }, { id: "CDI-02", source: "ehr", text: "Chronic diastolic" }, { id: "CDI-03", source: "ehr", text: "Chronic systolic" }, { id: "F4", source: "ehr", text: "Chronic diastolic (Ravi's visit)" }],
    versions: [{ v: "v1", effective: "2026-11-12", text: "Pre-fill heart failure queries to Dr. Meera Rao with \"chronic diastolic?\". Never code it without her answer.", why: "4 query answers" }],
  });
  return out;
}
