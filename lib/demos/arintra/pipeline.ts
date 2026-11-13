/**
 * Turns Lakeview's de-identified records into knowledge: clean, classify, extract patterns, link
 * evidence, resolve conflicts, human approval. Every pattern is counted from the rows, and every card
 * keeps the ids of the rows and policy sections behind it. Conflicts are settled by a fixed order:
 * payer contract, then CMS rules, then hospital policy, then learned patterns.
 */
import type { SourceId } from "./deid";
import { iso, type RawData } from "./types";

export type CardType = "Payer rule" | "Standard rule" | "Hospital policy" | "Coder pattern" | "Denial pattern" | "Doctor pattern";
export type Status = "Live" | "Rejected" | "Retired";
export interface Evidence { id: string; source: SourceId; text: string }
export interface Version { v: string; effective: string; text: string; why: string }
export interface Card {
  key: string; title: string; type: CardType;
  scope: { payer?: string; clinician?: string; specialty: string };
  evidence: Evidence[]; versions: Version[]; owner: string; status: Status;
  /** 1 payer contract, 2 CMS rules, 3 hospital policy, 4 learned pattern. */
  rank: 1 | 2 | 3 | 4;
  /** Why a human rejected or retired it. */
  decision?: string;
}

export const PRIORITY = ["Payer contract", "CMS rules", "Hospital policy", "Learned patterns"] as const;
/** Patterns are learned from records up to this date. */
export const LEARNED_ON = "2026-11-01";
const SPECIALTY = "Outpatient primary care";
const SUMMIT = "Summit Health Plan";

/** "## 4.2 Title" sections of a policy document. */
export function sections(md: string) {
  return [...md.matchAll(/^##\s+(\d+(?:\.\d+)?)\.?\s+(.+)\n([\s\S]*?)(?=^##\s|(?![\s\S]))/gm)].map((m) => ({ id: m[1], title: m[2].trim(), body: m[3].trim() }));
}
export function pastNotes(md: string) {
  return [...md.matchAll(/^## Note (PN-\d+)\n([\s\S]*?)(?=^## Note|(?![\s\S]))/gm)].map((m) => ({ id: m[1], body: m[2], assessment: m[2].match(/Assessment:\s*(.+)/)?.[1] ?? "" }));
}
export const mentionsHf = (t: string) => /heart failure|\bCHF\b/i.test(t);
export const hfTyped = (t: string) => /systolic|diastolic|reduced ejection|preserved ejection|HFrEF|HFpEF/i.test(t);

export function pipeline(raw: RawData) {
  const summit = sections(raw.summitPolicy), policy = sections(raw.policy), notes = pastNotes(raw.pastNotes);
  const sec = (list: { id: string; title: string }[], id: string) => list.find((s) => s.id === id)!;

  // ---- 1. Clean
  const seen = new Set<string>();
  const dupes = raw.claims.filter((c) => (seen.has(c.claim) ? true : (seen.add(c.claim), false)));
  const claims = raw.claims.filter((c, i) => raw.claims.findIndex((x) => x.claim === c.claim) === i);
  const empty = raw.workLog.filter((r) => !r.chart);
  const noSignal = raw.workLog.filter((r) => r.chart && r.ai_code === r.final_code);
  const work = raw.workLog.filter((r) => r.chart && r.ai_code !== r.final_code);
  const patientOnly = raw.problemList.problems.length + 1; // the problem list and today's note are used when coding, not learned from
  const items = raw.workLog.length + raw.claims.length + raw.appeals.length + raw.cdi.length + notes.length + raw.audits.length + raw.problemList.problems.length + policy.length + summit.length + raw.bulletins.length + raw.cms.ncci.length + 1 + 1;
  const removed = dupes.length + empty.length + noSignal.length + patientOnly;

  // ---- 2. Classify
  const classes: { type: CardType; n: number; from: string }[] = [
    { type: "Payer rule", n: summit.length + raw.bulletins.length, from: "Summit policy sections and bulletins" },
    { type: "Standard rule", n: raw.cms.ncci.length + 1, from: "Code pair edits and the coverage rule" },
    { type: "Hospital policy", n: policy.length, from: "Lakeview coding policy sections" },
    { type: "Coder pattern", n: work.length + raw.audits.length, from: "Coder edits and audits" },
    { type: "Denial pattern", n: claims.length + raw.appeals.length, from: "Claims and appeals" },
    { type: "Doctor pattern", n: notes.length + raw.cdi.length, from: "Past notes and doctor query answers" },
  ];

  // ---- 3 and 4. Extract patterns, each with the rows that prove it
  const ev = (id: string, source: SourceId, text: string): Evidence => ({ id, source, text });
  const denied25 = claims.filter((c) => c.status === "denied" && c.carc === "CO-4" && c.codes.some((x) => x.includes("-25")));
  const removed25 = work.filter((r) => /-25 removed/.test(r.reason));
  const hfNotes = notes.filter((n) => mentionsHf(n.assessment)), hfUntyped = hfNotes.filter((n) => !hfTyped(n.assessment));
  const hfRows = work.filter((r) => /HF type/.test(r.reason));
  const downgrades = work.filter((r) => r.ai_code === "99214" && r.final_code === "99213" && /MDM/.test(r.reason));
  const lateral = work.filter((r) => /laterality/.test(r.reason));
  const co11 = claims.filter((c) => c.carc === "CO-11"), co16 = claims.filter((c) => c.carc === "CO-16");
  const ups = work.filter((r) => r.ai_code === "99213" && r.final_code === "99214");
  const audit = (id: string) => { const a = raw.audits.find((x) => x.id === id)!; return ev(a.id, "coders", `Audit ${a.result}: ${a.note}`); };
  const claimEv = (c: (typeof claims)[number]) => ev(c.claim, "billing", `${c.codes.join(", ")} denied ${c.carc}: ${c.reason}`);
  const rowEv = (r: (typeof work)[number]) => ev(r.id, "coders", `${r.ai_code} to ${r.final_code}: ${r.reason}`);
  const appealEv = (id: string) => { const a = raw.appeals.find((x) => x.id === id)!; return ev(a.id, "billing", `Appeal ${a.outcome}: ${a.argument}`); };
  const v1 = (effective: string, text: string, why: string): Version => ({ v: "v1", effective, text, why });
  const sEff = (raw.summitPolicy.match(/Effective (\d{4}-\d{2}-\d{2})/) ?? [])[1] ?? "2025-07-01";
  const pEff = (raw.policy.match(/Effective (\d{4}-\d{2}-\d{2})/) ?? [])[1] ?? "2026-01-01";

  const t25 = `Summit pays -25 only when the note shows a separate, significant problem beyond the procedure. ${denied25.length} past -25 claims were denied (CO-4) when it did not.`;
  const suggested: Card[] = [
    {
      key: "summit-25", title: "Summit: -25 needs separate work", type: "Payer rule", scope: { payer: SUMMIT, specialty: SPECIALTY }, rank: 1, owner: "Revenue integrity lead", status: "Live",
      evidence: [ev("Summit 4.2", "payer", sec(summit, "4.2").title), ...denied25.map(claimEv), ...removed25.map(rowEv), audit("AU-02")],
      versions: [v1(sEff, "Summit pays -25 only when the note shows a separate, significant problem beyond the procedure.", "Summit policy 4.2"),
        { v: "v1.1", effective: LEARNED_ON, text: t25, why: `Strengthened by ${denied25.length} denials and ${removed25.length} coder edits` }],
    },
    {
      key: "meera-hf-query", title: "Dr. Meera: query heart failure type", type: "Doctor pattern", scope: { clinician: "Dr. Meera Rao", specialty: SPECIALTY }, rank: 4, owner: "CDI lead", status: "Live",
      evidence: [...hfUntyped.map((n) => ev(n.id, "ehr", `Note: "${n.assessment}"`)), ...raw.cdi.map((c) => ev(c.id, "ehr", `Query answered: ${c.answer}`)), ...hfRows.map(rowEv), ev("Policy 3", "coders", sec(policy, "3").title)],
      versions: [v1(LEARNED_ON, `Dr. Meera Rao rarely states the heart failure type (${hfUntyped.length} of ${hfNotes.length} past notes). Query her before coding heart failure. Do not guess.`, `${hfUntyped.length} notes, ${raw.cdi.length} query answers`)],
    },
    {
      key: "em-downgrade", title: "E/M: 99214 needs 2 chronic conditions", type: "Coder pattern", scope: { specialty: SPECIALTY }, rank: 4, owner: "Coding lead", status: "Live",
      evidence: [...downgrades.map(rowEv), audit("AU-05")],
      versions: [v1(LEARNED_ON, `Coders lower 99214 to 99213 when only 1 chronic condition is addressed (${downgrades.length} edits). Check the problem count before choosing 99214.`, `${downgrades.length} coder edits`)],
    },
    {
      key: "laterality", title: "Always code laterality", type: "Hospital policy", scope: { specialty: SPECIALTY }, rank: 3, owner: "Coding lead", status: "Live",
      evidence: [ev("Policy 2", "coders", sec(policy, "2").title), ...lateral.map(rowEv), audit("AU-03")],
      versions: [v1(pEff, "Always code laterality when the note states a side. If it doesn't, query the doctor.", "Lakeview policy 2")],
    },
    {
      key: "summit-lt-rt", title: "Summit: LT or RT on limb skin procedures", type: "Payer rule", scope: { payer: SUMMIT, specialty: SPECIALTY }, rank: 1, owner: "Revenue integrity lead", status: "Live",
      evidence: [ev("Summit 5.1", "payer", sec(summit, "5.1").title), ...co16.map(claimEv), appealEv("AP-4")],
      versions: [v1(sEff, "Summit needs LT or RT on skin procedures on a limb. A missing modifier is fixed with a corrected claim, not an appeal.", "Summit policy 5.1")],
    },
    {
      key: "summit-11400-dx", title: "Summit: lesion removal needs a specific diagnosis", type: "Payer rule", scope: { payer: SUMMIT, specialty: SPECIALTY }, rank: 1, owner: "Revenue integrity lead", status: "Live",
      evidence: [ev("Summit 6.3", "payer", sec(summit, "6.3").title), ...co11.map(claimEv), appealEv("AP-3")],
      versions: [v1(sEff, "Summit pays 11400 to 11446 only with a skin neoplasm diagnosis that states site and side (such as D22.62), not L98.9 or D22.9.", "Summit policy 6.3")],
    },
    {
      key: "ncci-em-procedure", title: "Code pair edit: E/M with a minor procedure", type: "Standard rule", scope: { specialty: SPECIALTY }, rank: 2, owner: "Coding lead", status: "Live",
      evidence: raw.cms.ncci.filter((n) => n.modifierAllowed).map((n) => ev(n.id, "standards", `${n.column1} with ${n.column2}: ${n.rule}`)),
      versions: [v1(raw.cms.codeSet.effective, "An E/M on the same day as a minor procedure is bundled into the procedure unless -25 shows separate work. A simple repair is part of the excision.", raw.cms.codeSet.label)],
    },
    {
      key: "lcd-lesion", title: "Coverage: say why the lesion came off", type: "Standard rule", scope: { specialty: SPECIALTY }, rank: 2, owner: "Coding lead", status: "Live",
      evidence: [ev(raw.cms.lcd.id, "standards", raw.cms.lcd.title)],
      versions: [v1(raw.cms.lcd.effective, "Benign lesion removal is covered when the note says why: irritated, bleeding, inflamed or changed.", raw.cms.lcd.id)],
    },
    {
      key: "em-grid", title: "E/M level by the MDM grid", type: "Hospital policy", scope: { specialty: SPECIALTY }, rank: 3, owner: "Coding lead", status: "Live",
      evidence: [ev("Policy 1", "coders", sec(policy, "1").title), audit("AU-05"), audit("AU-06")],
      versions: [v1(pEff, "Choose the E/M level that 2 of the 3 MDM parts support: problems, data, risk. The decision to do a minor procedure belongs to the procedure.", "Lakeview policy 1")],
    },
    {
      key: "hospital-25", title: "Hospital: add -25 when a chronic condition is managed", type: "Hospital policy", scope: { specialty: SPECIALTY }, rank: 3, owner: "Coding lead", status: "Retired",
      evidence: [ev("Policy 4", "coders", sec(policy, "4").title)],
      versions: [v1(pEff, "Append -25 to the E/M whenever a chronic condition is also managed at a procedure visit.", "Lakeview policy 4")],
      decision: "Conflicts with Summit policy 4.2. The payer contract wins; the coding lead confirmed and will update policy 4.",
    },
    {
      key: "upcode-dm", title: "Use 99214 for every diabetes visit", type: "Coder pattern", scope: { specialty: SPECIALTY }, rank: 4, owner: "Coding lead", status: "Rejected",
      evidence: ups.map(rowEv),
      versions: [v1(LEARNED_ON, "Use 99214 for every diabetes visit.", `${ups.length} coder edit`)],
      decision: `Only ${ups.length} edit supports it, it only raises codes, and the grid decides the level. Rejected.`,
    },
  ];

  // ---- 5. Resolve conflicts
  const conflict = { a: "hospital-25", b: "summit-25", winner: "summit-25", rule: `${PRIORITY[0]} beats ${PRIORITY[2]}` };

  const links = suggested.reduce((n, c) => n + c.evidence.length, 0);
  const live = suggested.filter((c) => c.status === "Live");
  const stages = [
    { id: "clean", name: "Clean", in: items, out: items - removed, example: `Removed ${dupes.length} duplicate claim, ${empty.length} empty row, ${noSignal.length} rows with no change, and ${patientOnly} patient-only records (used when coding, never learned).` },
    { id: "classify", name: "Classify", in: items - removed, out: items - removed, example: classes.map((c) => `${c.n} ${c.type.toLowerCase()}`).join(", ") + "." },
    { id: "extract", name: "Extract patterns", in: items - removed, out: suggested.length, example: `"${t25}"` },
    { id: "link", name: "Link evidence", in: suggested.length, out: links, example: `Each pattern points to its rows: ${denied25.map((c) => c.claim).join(", ")}, Summit 4.2.` },
    { id: "resolve", name: "Resolve conflicts", in: suggested.length, out: suggested.length - 1, example: "Hospital policy 4 says always add -25; Summit 4.2 says only with separate work. Payer contract wins." },
    { id: "approve", name: "Human approval", in: suggested.length - 1, out: live.length, example: `${live.length} approved and live, 1 rejected: "Use 99214 for every diabetes visit".` },
  ];
  return { stages, classes, cards: suggested, conflict, counts: { items, removed, suggested: suggested.length, links, live: live.length }, rows: { claims, work } };
}

export type Pipeline = ReturnType<typeof pipeline>;
export const isoDate = iso;
