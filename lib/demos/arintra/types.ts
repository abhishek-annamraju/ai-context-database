/**
 * Types for /arintra-demo: Lakeview Regional Health (synthetic), its 5 sources, and what the context
 * layer makes of them. The raw files live in content/arintra/lakeview; see load.ts.
 */

export interface WorkRow { id: string; chart: string; patient: string; dos: string; provider: string; payer: string; ai_code: string; final_code: string; reason: string; coder: string }
export interface Audit { id: string; chart: string; date: string; result: "pass" | "fail"; note: string }
export interface Claim { claim: string; patient: string; member_id: string; dos: string; payer: string; codes: string[]; dx: string[]; status: "paid" | "denied"; carc: string; reason: string; billed: number; paid: number }
export interface Appeal { id: string; claim: string; patient: string; filed: string; outcome: "won" | "lost"; argument: string; evidence: string[] }
export interface Cdi { id: string; patient: string; dos: string; provider: string; question: string; answer: string; answered: string }
export interface Problem { text: string; icd10: string; status: string; since: string }
export interface ProblemList { patient: string; mrn: string; updated: string; problems: Problem[] }
export interface Bulletin { id: string; title: string; published: string; effective: string; section: string; old: string; new: string }
export interface Ncci { id: string; column1: string; column2: string; rule: string; modifierAllowed: boolean }
export interface Cms { codeSet: { label: string; effective: string }; ncci: Ncci[]; lcd: { id: string; title: string; rule: string; effective: string }; codes: Record<string, string> }
export interface UpdateChange { label: string; code: string; old: string; new: string }
export interface Update { id: "A" | "B" | "C"; title: string; from: string; effective: string; changes: UpdateChange[]; cards: string[]; stale: { card: string; why: string }[]; cardText: Record<string, string> }
export type Signal = "query_open" | "minus25_unclear" | "new_rule_week" | "single_chronic";
export interface QueueChart { id: string; label: string; patient: string; dos: string; summary: string; codes: string[]; base: number; signals: Signal[] }
export interface FeedbackItem { id: string; kind: "coder_edit" | "denial" | "appeal_won" | "doctor_answer"; title: string; raw: string; card: string; effect: "strengthened" | "new"; summary: string }
export interface Guardrail { id: string; kind: "one_off" | "conflict" | "upcoding"; title: string; text: string; signals?: number; needed?: number; conflictsWith?: string; edits?: ("up" | "down")[]; outcome: "held" | "blocked" | "flagged" }

/** Everything read from the 5 sources and the demo's scenario files. */
export interface RawData {
  note: string; pastNotes: string; problemList: ProblemList; cdi: Cdi[];
  workLog: WorkRow[]; audits: Audit[]; policy: string;
  claims: Claim[]; appeals: Appeal[];
  summitPolicy: string; bulletins: Bulletin[];
  cms: Cms;
  updates: Update[]; queue: QueueChart[]; feedback: { items: FeedbackItem[]; guardrails: Guardrail[] };
}

/** "11/04/2026" to "2026-11-04". */
export const iso = (us: string) => { const m = us.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[1]}-${m[2]}` : us; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11-04" to "4 Nov 2026". */
export const day = (d: string) => { const x = iso(d); return `${Number(x.slice(8, 10))} ${MONTHS[Number(x.slice(5, 7)) - 1]} ${x.slice(0, 4)}`; };
