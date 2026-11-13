/**
 * Coding Ravi's visit two ways, on the de-identified note. The generic coder maps words to codes, the
 * way a model with no hospital or payer knowledge would. The context coder applies the live knowledge
 * cards in force on the date of service: the MDM grid, the coder pattern, Summit's -25, modifier and
 * diagnosis rules, coverage, laterality, and Dr. Meera's query pattern. Every code keeps the sentence
 * that supports it, the card versions used, and the evidence behind them. No AI service is called.
 */
import type { Card } from "./pipeline";
import { ruleFor } from "./versions";

export type CodeKind = "E/M" | "Modifier" | "CPT" | "ICD-10" | "Query";
export interface UsedCard { key: string; title: string; v: string; text: string; evidence: string[] }
export interface Code {
  id: string; code: string; label: string; kind: CodeKind;
  /** The sentence in the note that supports it. */
  sentence: string;
  why: string; cards: UsedCard[]; hcc?: boolean;
  flag?: { level: "risk" | "query" | "gap"; text: string; evidence: string[] };
}

export function sentences(note: string) {
  return note.split("\n").flatMap((l) => l.split(/(?<!^\d\.)(?<=\.)\s+(?=[A-Z0-9])/)).map((s) => s.trim()).filter(Boolean);
}
/** The code set in force on a date of service. Code set 2027 is the simulated update in Step 4. */
export const codeSetFor = (dos: string) => (dos >= "2027-01-01" ? "Code set 2027" : "Code set 2026");
const find = (note: string, re: RegExp) => sentences(note).find((s) => re.test(s)) ?? "";

// ------------------------------------------------------------------ generic AI (no context)
/** Word-to-code mapping, -25 added whenever there is a procedure, nothing checked. Flags show what the context layer knows about each choice. */
export function genericCode(note: string, cards: Card[]): Code[] {
  const ids = (key: string, re?: RegExp) => (cards.find((c) => c.key === key)?.evidence ?? []).filter((e) => !re || re.test(e.id)).map((e) => `${e.id}: ${e.text}`);
  return [
    { id: "g-em", code: "99214", label: "Office visit, moderate", kind: "E/M", sentence: find(note, /Start empagliflozin/), why: "A medicine was started, so it picked a moderate visit.", cards: [] },
    { id: "g-25", code: "-25", label: "Separate E/M on a procedure day", kind: "Modifier", sentence: find(note, /Removed today/), why: "A procedure was done the same day, so it added -25 automatically.", cards: [],
      flag: { level: "risk", text: "Added without checking for separate work. Summit has denied this before.", evidence: ids("summit-25", /^CLM/) } },
    { id: "g-11400", code: "11400", label: "Excision, benign lesion, arm, 0.5 cm or less", kind: "CPT", sentence: find(note, /Excised diameter/), why: "Lesion excision of 0.4 cm.", cards: [],
      flag: { level: "risk", text: "No LT or RT modifier. Summit denied a limb procedure for this.", evidence: ids("summit-lt-rt", /^CLM/) } },
    { id: "g-dx-skin", code: "D22.9", label: "Nevus, site not stated", kind: "ICD-10", sentence: find(note, /compound nevus/), why: "The note says nevus.", cards: [],
      flag: { level: "risk", text: "Laterality and site missing. 11400 with an unspecified skin diagnosis was denied (CO-11).", evidence: ids("summit-11400-dx", /^CLM/) } },
    { id: "g-dm", code: "E11.9", label: "Type 2 diabetes without complications", kind: "ICD-10", sentence: find(note, /Type 2 diabetes with diabetic/), why: "The note says type 2 diabetes.", cards: [],
      flag: { level: "gap", text: "Misses the diabetes and kidney link (E11.22). HCC-relevant detail is lost.", evidence: [] } },
    { id: "g-ckd", code: "N18.9", label: "Chronic kidney disease, stage not stated", kind: "ICD-10", sentence: find(note, /CKD stage 3a/), why: "The note says chronic kidney disease.", cards: [],
      flag: { level: "gap", text: "The note states stage 3a, but the stage was not used.", evidence: [] } },
    { id: "g-hf", code: "I50.9", label: "Heart failure, unspecified", kind: "ICD-10", sentence: find(note, /Heart failure, stable/), why: "The note says heart failure.", cards: [],
      flag: { level: "risk", text: "Type guessed as unspecified. Dr. Meera's past notes needed a query every time.", evidence: ids("meera-hf-query", /^CDI|^WL/) } },
  ];
}

// ------------------------------------------------------------------ AI with context
const CHRONIC = /diabetes|kidney|heart failure|hypertension|COPD|hyperlipidemia/i;
const TESTS = [/HbA1c/, /Creatinine/, /albumin to creatinine/, /Potassium/];

/** MDM from the note, the way Lakeview's grid reads it. */
export function mdm(note: string) {
  const plan = note.split(/ASSESSMENT AND PLAN/)[1]?.split(/PROCEDURE NOTE/)[0] ?? "";
  const problems = plan.split("\n").filter((l) => /^\d\.\s/.test(l));
  const chronic = problems.filter((l) => CHRONIC.test(l) && !/lesion/i.test(l));
  const dataLine = find(note, /reviewed/i) + " " + note.split(/DATA REVIEWED/)[1]?.split(/\n\n/)[0];
  const tests = TESTS.filter((re) => re.test(dataLine)).length;
  const rx = /\b(Start|Increase|Stop)\s+[a-z]+/.test(plan);
  const parts = { problems: chronic.length >= 2, data: tests >= 3, risk: rx };
  const moderate = Object.values(parts).filter(Boolean).length >= 2;
  return { chronic: chronic.length, tests, rx, parts, level: moderate ? "99214" : "99213" };
}

export function contextCode(note: string, cards: Card[], dos: string, opts: { addendum?: string } = {}): Code[] {
  const use = (key: string): UsedCard => {
    const c = cards.find((x) => x.key === key)!, v = ruleFor(c, dos)!;
    return { key, title: c.title, v: v.v, text: v.text, evidence: c.evidence.map((e) => `${e.id}: ${e.text}`) };
  };
  const m = mdm(note);
  const out: Code[] = [];
  out.push({ id: "c-em", code: m.level, label: m.level === "99214" ? "Office visit, moderate MDM" : "Office visit, low MDM", kind: "E/M",
    sentence: find(note, /Start empagliflozin/),
    why: `MDM ${m.level === "99214" ? "moderate" : "low"}: ${m.chronic} chronic conditions addressed, ${m.tests} test results reviewed${m.rx ? ", a prescription started" : ""}. ${m.chronic >= 2 ? "2 or more chronic conditions, so no downgrade." : "Only 1 chronic condition: 99213."}`,
    cards: [use("em-grid"), use("em-downgrade")] });

  // -25: a separate problem, documented apart from the procedure; from 1 Dec 2026 also a different diagnosis on the E/M line.
  const separate = find(note, /separate problem from the lesion/);
  const v25 = ruleFor(cards.find((c) => c.key === "summit-25")!, dos)!;
  const needsDx = Number(v25.v.replace(/^v/, "")) >= 2;
  // The E/M line carries the diabetes diagnosis; the procedure carries the nevus: different diagnoses.
  const dxOk = !needsDx || (/Type 2 diabetes/.test(note) && /nevus/.test(note));
  const ok25 = !!separate && m.chronic >= 1 && dxOk;
  out.push(ok25
    ? { id: "c-25", code: "-25", label: "Separate E/M on a procedure day", kind: "Modifier", sentence: separate,
      why: `Supported: the plan treats diabetes and kidney disease as a separate problem from the lesion, documented apart from the procedure${needsDx ? ", and the E/M line carries E11.22, not the lesion's diagnosis" : ""}.`,
      cards: [use("summit-25"), use("ncci-em-procedure")] }
    : { id: "c-25", code: "-25", label: "Held: support missing", kind: "Modifier", sentence: "", why: "Not added.", cards: [use("summit-25")],
      flag: { level: "risk", text: "Add -25 only when the plan shows a separate problem. Missing: a separate problem documented apart from the procedure.", evidence: [] } });

  const size = Number(note.match(/Excised diameter (\d+(?:\.\d+)?) cm/)?.[1] ?? 9);
  const reason = /irritated|grown|bleeding|inflamed|changed/i.test(find(note, /Indication/));
  if (size <= 0.5) out.push({ id: "c-11400", code: "11400", label: "Excision, benign lesion, arm, 0.5 cm or less", kind: "CPT", sentence: find(note, /Excised diameter/),
    why: `Excised diameter ${size} cm on the forearm. ${reason ? "The note says why it came off, so coverage is met." : "No reason stated."} The simple closure is part of the excision and is not billed.`,
    cards: [use("lcd-lesion"), use("ncci-em-procedure")] });
  const side = /left/i.test(find(note, /Procedure:/)) ? "LT" : /right/i.test(find(note, /Procedure:/)) ? "RT" : "";
  if (side) out.push({ id: "c-lt", code: side, label: side === "LT" ? "Left side" : "Right side", kind: "Modifier", sentence: find(note, /Procedure:/),
    why: "The procedure note states the side, and Summit needs it on limb skin procedures.", cards: [use("summit-lt-rt"), use("laterality")] });
  if (/compound nevus/.test(note) && /left/i.test(find(note, /compound nevus/))) out.push({ id: "c-dx-skin", code: "D22.62", label: "Nevus, left upper limb", kind: "ICD-10", sentence: find(note, /compound nevus/),
    why: "Clinically a benign nevus on the left forearm: site and side coded, as Summit requires for 11400. Pathology can refine it later.", cards: [use("summit-11400-dx"), use("laterality")] });
  const codeSet: UsedCard = { key: "code-set", title: codeSetFor(dos), v: codeSetFor(dos).replace(/^Code set /, ""), text: "E11.22 needs a second code for the CKD stage. Use the most specific code the note supports.", evidence: ["Standard rules: code set in force on the date of service"] };
  if (/Type 2 diabetes with diabetic chronic kidney disease/i.test(note)) out.push({ id: "c-dm", code: "E11.22", label: "Type 2 diabetes with diabetic CKD", kind: "ICD-10", sentence: find(note, /^1\. Type 2 diabetes/), hcc: true,
    why: "The note links diabetes and kidney disease, so the combination code applies. It needs a second code for the CKD stage.", cards: [codeSet] });
  const stage = note.match(/CKD stage (3a|3b|4|5)/)?.[1];
  if (stage) out.push({ id: "c-ckd", code: stage === "3a" ? "N18.31" : stage === "3b" ? "N18.32" : `N18.${stage}`, label: `Chronic kidney disease, stage ${stage}`, kind: "ICD-10", sentence: find(note, /CKD stage/), hcc: true,
    why: `Stage ${stage} is stated with the eGFR, so it is coded, not left unspecified.`, cards: [codeSet] });

  // Heart failure: never guessed.
  const typed = opts.addendum?.match(/chronic diastolic/i);
  if (typed) out.push({ id: "c-hf", code: "I50.32", label: "Chronic diastolic heart failure", kind: "ICD-10", sentence: opts.addendum!, hcc: true,
    why: "Dr. Meera answered the query and signed an addendum: chronic diastolic.", cards: [use("meera-hf-query")] });
  else if (/heart failure/i.test(note)) out.push({ id: "c-hf", code: "Query", label: "Ask Dr. Meera: heart failure type and acuity", kind: "Query", sentence: find(note, /Heart failure, stable/),
    why: "Heart failure is addressed in the plan with no type. The context does not guess: it sends a query and holds the code.", cards: [use("meera-hf-query")],
    flag: { level: "query", text: "Query sent to Dr. Meera Rao. The chart waits for her answer.", evidence: [] } });
  return out;
}
