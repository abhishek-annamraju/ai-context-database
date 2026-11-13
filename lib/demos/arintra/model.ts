/**
 * Everything /arintra-demo shows, worked out once from the synthetic files (at build time, on the
 * server): the 5 sources, de-identification, the knowledge pipeline and cards, the simulated updates
 * and their impact, both codings of Ravi's visit, the confidence queue, and the feedback loop.
 */
import { contextCode, genericCode } from "./coder";
import { deidAll, type SourceId } from "./deid";
import { cardsAfterFeedback, learn } from "./feedback";
import { pipeline, sections } from "./pipeline";
import { iso, type RawData } from "./types";
import { applyUpdates, impactOf } from "./versions";

/** Ravi's date of service, and "today" in the demo. */
export const DOS = "2026-11-04";
export const TODAY = "2026-11-12";
/** Dr. Meera's signed answer to the heart failure query (Step 7). */
export const ADDENDUM = "Addendum: chronic diastolic heart failure, stable. Signed by [CLINICIAN-A].";

export interface SourceCard { id: SourceId; name: string; kind: string; contains: string[]; records: number; updated: string; phi: number; files: string[] }

const latest = (ds: string[]) => ds.filter(Boolean).map(iso).sort().at(-1) ?? "";

export function buildModel(raw: RawData) {
  const deid = deidAll(raw);
  const pipe = pipeline(raw);
  const cards = applyUpdates(pipe.cards, raw.updates);
  const impacts = raw.updates.map((u) => impactOf(u, raw));
  const note = deid.note.cleanApproved;
  const generic = genericCode(note, cards);
  const context = contextCode(note, cards, DOS);
  const fb = learn(raw, cards);
  const after = cardsAfterFeedback(cards);
  const withAnswer = `${note}\n${ADDENDUM}`;
  const replay = contextCode(withAnswer, after, DOS, { addendum: ADDENDUM });
  const hasQuery = context.some((c) => c.kind === "Query");
  const queue = raw.queue.map((q) => (q.id === "CH-2200" ? { ...q, signals: hasQuery ? q.signals : q.signals.filter((s) => s !== "query_open") } : q));

  const sources: SourceCard[] = [
    { id: "ehr", name: "EHR records", kind: "Epic or athenahealth-style export", contains: ["Today's signed note for Ravi", `${pipeNotes(raw)} past notes by Dr. Meera`, "Ravi's problem list", `${raw.cdi.length} CDI queries and answers`],
      records: 1 + pipeNotes(raw) + raw.problemList.problems.length + raw.cdi.length, updated: latest([raw.problemList.updated, "11/04/2026"]), phi: deid.bySource.ehr,
      files: ["ehr/visit-note-ravi.md", "ehr/past-notes.md", "ehr/problem-list.json", "ehr/cdi-queries.json"] },
    { id: "coders", name: "Coder work log", kind: "Edits, audits and coding policy", contains: [`${raw.workLog.length} coder log rows`, `${raw.audits.length} internal audits`, `Coding policy, ${sections(raw.policy).length} sections`],
      records: raw.workLog.length + raw.audits.length + sections(raw.policy).length, updated: latest([...raw.workLog.map((r) => r.dos), ...raw.audits.map((a) => a.date)]), phi: deid.bySource.coders,
      files: ["coders/work-log.json", "coders/audits.json", "coders/coding-policy.md"] },
    { id: "billing", name: "Billing and denials", kind: "837 claims and 835 remits, simplified", contains: [`${raw.claims.length} claim rows`, `${raw.claims.filter((c) => c.status === "denied").length} denials with reason codes`, `${raw.appeals.length} appeal outcomes`],
      records: raw.claims.length + raw.appeals.length, updated: latest([...raw.claims.map((c) => c.dos), ...raw.appeals.map((a) => a.filed)]), phi: deid.bySource.billing,
      files: ["billing/claims.json", "billing/appeals.json"] },
    { id: "payer", name: "Payer policy", kind: "Summit Health Plan", contains: ["Modifier -25 policy (4.2)", "Anatomic modifiers (5.1)", "Diagnosis needed for lesion removal (6.3)", `${raw.bulletins.length} bulletin with an effective date`],
      records: sections(raw.summitPolicy).length + raw.bulletins.length, updated: latest(raw.bulletins.map((b) => b.published)), phi: deid.bySource.payer,
      files: ["payer/summit-policy.md", "payer/bulletins.json"] },
    { id: "standards", name: "Standard rules", kind: "CMS-style, simplified", contains: [`${raw.cms.ncci.length} code pair edits`, "1 coverage rule", raw.cms.codeSet.label],
      records: raw.cms.ncci.length + 2, updated: raw.cms.codeSet.effective, phi: deid.bySource.standards,
      files: ["standards/cms.json"] },
  ];

  const live = cards.filter((c) => c.status === "Live");
  return {
    sources, deid: { note: deid.note, byType: deid.byType, total: deid.total, bySource: deid.bySource, clinicians: deid.clinicians },
    pipeline: { stages: pipe.stages, classes: pipe.classes, conflict: pipe.conflict, counts: pipe.counts },
    cards, updates: raw.updates, impacts, codeSet: raw.cms.codeSet, codes: raw.cms.codes,
    note, generic, context, queue, dos: DOS, today: TODAY,
    feedback: { ...fb, after: after.filter((c) => c.key === "appeal-25" || c.key === "meera-hf-answers") }, replay, addendum: ADDENDUM,
    facts: {
      identifiers: deid.total, live: live.length, suggested: pipe.counts.suggested,
      updated: cards.filter((c) => c.versions.some((v) => v.why.startsWith("Update"))).length,
      learned: fb.learned, blocked: fb.guards.length,
      risks: generic.filter((c) => c.flag?.level === "risk").length,
    },
  };
}
const pipeNotes = (raw: RawData) => (raw.pastNotes.match(/^## Note /gm) ?? []).length;
export type Model = ReturnType<typeof buildModel>;
