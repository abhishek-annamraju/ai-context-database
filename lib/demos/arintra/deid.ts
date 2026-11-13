/**
 * De-identification for /arintra-demo, based on the HIPAA Safe Harbor list of 18 identifiers. Runs on
 * every document before anything is learned. Pass 1 finds labelled fields, known names, numbers,
 * addresses and dates; pass 2 (the residual risk check) looks for names that slipped through in free
 * text, such as "per wife Anita", and holds them for a human reviewer. Spans are kept so the raw text can
 * be shown with every identifier highlighted next to the cleaned version.
 *
 * Dates: the date of service is kept as a month (the code set and rules in force depend on it); every
 * other date becomes a day count relative to the visit. Clinicians become stable codes ([CLINICIAN-A])
 * so doctor patterns can be learned without tying a doctor to a patient.
 */
import { iso, type Claim, type RawData, type WorkRow } from "./types";

export type PhiType = "NAME" | "RELATIVE" | "CLINICIAN" | "DOB" | "MRN" | "MEMBER_ID" | "PHONE" | "ADDRESS" | "DATE";
export const PHI_LABEL: Record<PhiType, string> = {
  NAME: "Patient names", RELATIVE: "Relatives' names", CLINICIAN: "Clinician tied to a patient", DOB: "Dates of birth", MRN: "Medical record numbers",
  MEMBER_ID: "Insurance member IDs", PHONE: "Phone numbers", ADDRESS: "Street addresses", DATE: "Exact dates",
};
/** Which of the 18 Safe Harbor identifiers each type is. Clinicians are an extra, stricter choice. */
export const SAFE_HARBOR: Record<PhiType, string> = {
  NAME: "#1 Names", RELATIVE: "#1 Names (of relatives)", ADDRESS: "#2 Places smaller than a state", DOB: "#3 Dates", DATE: "#3 Dates",
  PHONE: "#4 Phone numbers", MRN: "#8 Medical record numbers", MEMBER_ID: "#9 Health plan member numbers", CLINICIAN: "Extra: doctor and patient together",
};

export interface Span { start: number; end: number; type: PhiType; text: string; token: string; pass: 1 | 2 }
export interface Context { names: string[]; clinicians: Map<string, string>; dos?: string }
export interface Result { raw: string; spans: Span[]; clean: string; cleanApproved: string; counts: Partial<Record<PhiType, number>> }

const DAY = 86_400_000;
const rel = (d: string, dos: string) => {
  const n = Math.round((Date.parse(iso(d)) - Date.parse(iso(dos))) / DAY);
  return n === 0 ? "[DATE: day of visit]" : `[DATE: ${Math.abs(n)} days ${n < 0 ? "before" : "after"} visit]`;
};
const month = (d: string) => iso(d).slice(0, 7);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A stable code for each clinician, in the order they are first seen. */
export function clinicianToken(ctx: Context, name: string) {
  const key = name.replace(/^Dr\.\s+/, "").replace(/,?\s*MD$/, "").trim();
  if (!ctx.clinicians.has(key)) ctx.clinicians.set(key, `[CLINICIAN-${String.fromCharCode(65 + ctx.clinicians.size)}]`);
  return ctx.clinicians.get(key)!;
}

const RELATION = /\b(?:wife|husband|son|daughter|mother|father|sister|brother|neighbou?r|friend|caregiver)\s+([A-Z][a-z]+)\b/g;

export function deidText(raw: string, ctx: Context): Result {
  const found: Span[] = [];
  const add = (start: number, text: string, type: PhiType, token: string, pass: 1 | 2 = 1) => found.push({ start, end: start + text.length, type, text, token, pass });
  const each = (re: RegExp, fn: (m: RegExpExecArray) => void) => { for (const m of raw.matchAll(re)) fn(m as RegExpExecArray); };
  const group = (m: RegExpExecArray, g: number) => m.index! + m[0].indexOf(m[g]);

  each(/^(?:Patient|Name):\s*(.+)$/gm, (m) => add(group(m, 1), m[1].trim(), "NAME", "[PATIENT]"));
  each(/^Address:\s*(.+)$/gm, (m) => add(group(m, 1), m[1].trim(), "ADDRESS", "[ADDRESS]"));
  each(/DOB:\s*(\d{2}\/\d{2}\/\d{4})/g, (m) => add(group(m, 1), m[1], "DOB", "[DOB]"));
  each(/\bLRH-\d{8}\b/g, (m) => add(m.index!, m[0], "MRN", "[MRN]"));
  each(/\bSHP-\d{4}-\d{4}\b/g, (m) => add(m.index!, m[0], "MEMBER_ID", "[MEMBER-ID]"));
  each(/\(\d{3}\)\s?\d{3}-\d{4}/g, (m) => add(m.index!, m[0], "PHONE", "[PHONE]"));
  each(/\bDr\.\s+[A-Z][a-z]+\s+[A-Z][a-z]+(?:,\s*MD)?/g, (m) => add(m.index!, m[0], "CLINICIAN", clinicianToken(ctx, m[0].slice(4))));
  // Known patient names anywhere in free text: full names first, then first or last names alone.
  const parts = [...new Set(ctx.names.flatMap((n) => [n, ...n.split(" ")]).filter((w) => w.length >= 3))].sort((a, b) => b.length - a.length);
  if (parts.length) each(new RegExp(`\\b(?:${parts.map(esc).join("|")})\\b`, "g"), (m) => add(m.index!, m[0], "NAME", "[PATIENT]"));
  each(/(Date of service:\s*)?\b(\d{2}\/\d{2}\/\d{4})\b/g, (m) => {
    const d = m[2], start = group(m, 2);
    if (m[1]) add(start, d, "DATE", `${month(d)} (month kept for code-set version)`);
    else add(start, d, "DATE", ctx.dos ? rel(d, ctx.dos) : "[DATE]");
  });
  each(/\bin (January|February|March|April|May|June|July|August|September|October|November|December)\b/g, (m) => add(group(m, 1), m[1], "DATE", "[EARLIER MONTH]"));

  // Earliest start wins; at the same start, the longer match.
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const spans: Span[] = [];
  for (const s of found) if (!spans.length || s.start >= spans[spans.length - 1].end) spans.push(s);

  // Pass 2, the residual risk check: a name next to a relation word that pass 1 did not catch.
  for (const m of raw.matchAll(RELATION)) {
    const start = m.index! + m[0].lastIndexOf(m[1]);
    if (!spans.some((s) => start < s.end && start + m[1].length > s.start)) spans.push({ start, end: start + m[1].length, type: "RELATIVE", text: m[1], token: "[RELATIVE]", pass: 2 });
  }
  spans.sort((a, b) => a.start - b.start);

  const build = (approved: boolean) => {
    let out = "", at = 0;
    for (const s of spans) { out += raw.slice(at, s.start) + (s.pass === 2 && !approved ? s.text : s.token); at = s.end; }
    return out + raw.slice(at);
  };
  const counts: Partial<Record<PhiType, number>> = {};
  for (const s of spans) counts[s.type] = (counts[s.type] ?? 0) + 1;
  return { raw, spans, clean: build(false), cleanApproved: build(true), counts };
}

/** Every patient name the sources mention, from labelled fields and record columns. */
export function patientNames(raw: RawData) {
  const fromText = [raw.note, raw.pastNotes].flatMap((t) => [...t.matchAll(/^Patient:\s*(.+)$/gm)].map((m) => m[1].trim()));
  const fromRows = [raw.problemList.patient, ...raw.cdi.map((c) => c.patient), ...raw.workLog.map((r) => r.patient), ...raw.claims.map((c) => c.patient), ...raw.appeals.map((a) => a.patient), ...raw.queue.map((q) => q.patient)];
  return [...new Set([...fromText, ...fromRows].filter(Boolean))];
}

export const newContext = (raw: RawData, dos?: string): Context => ({ names: patientNames(raw), clinicians: new Map(), dos });

/** De-identify one record: identifier columns become tokens, free text goes through deidText. */
export function deidRecord<T extends object>(row: T, ctx: Context): { row: T; counts: Partial<Record<PhiType, number>> } {
  const counts: Partial<Record<PhiType, number>> = {};
  const bump = (t: PhiType, n = 1) => { counts[t] = (counts[t] ?? 0) + n; };
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (typeof v !== "string" || !v) { out[k] = v; continue; }
    if (k === "patient") { out[k] = "[PATIENT]"; bump("NAME"); }
    else if (k === "member_id") { out[k] = "[MEMBER-ID]"; bump("MEMBER_ID"); }
    else if (k === "mrn") { out[k] = "[MRN]"; bump("MRN"); }
    else if (k === "provider") { out[k] = clinicianToken(ctx, v); bump("CLINICIAN"); }
    else if (k === "dos") { out[k] = month(v); bump("DATE"); }
    else if (["question", "answer", "argument", "note", "raw", "reason"].includes(k)) {
      const r = deidText(v, ctx);
      out[k] = r.cleanApproved;
      for (const [t, n] of Object.entries(r.counts)) bump(t as PhiType, n);
    } else out[k] = v;
  }
  return { row: out as T, counts };
}

const merge = (a: Partial<Record<PhiType, number>>, b: Partial<Record<PhiType, number>>) => {
  const o = { ...a };
  for (const [t, n] of Object.entries(b)) o[t as PhiType] = (o[t as PhiType] ?? 0) + (n ?? 0);
  return o;
};
const total = (c: Partial<Record<PhiType, number>>) => Object.values(c).reduce((n, x) => n + (x ?? 0), 0);

export type SourceId = "ehr" | "coders" | "billing" | "payer" | "standards";

/** The whole corpus, de-identified: what each source loses, and the clean records the pipeline learns from. */
export function deidAll(raw: RawData) {
  const ctx = newContext(raw, "11/04/2026");
  const note = deidText(raw.note, ctx);
  const plain = { ...ctx, dos: undefined };
  const past = deidText(raw.pastNotes, plain);
  const problems = deidRecord({ patient: raw.problemList.patient, mrn: raw.problemList.mrn }, plain);
  const cdi = raw.cdi.map((c) => deidRecord(c, plain));
  const work = raw.workLog.map((r) => deidRecord(r, plain));
  const claims = raw.claims.map((c) => deidRecord(c, plain));
  const appeals = raw.appeals.map((a) => deidRecord(a, plain));
  const by: Record<SourceId, Partial<Record<PhiType, number>>> = {
    ehr: [note.counts, past.counts, problems.counts, ...cdi.map((x) => x.counts)].reduce(merge, {}),
    coders: work.map((x) => x.counts).reduce(merge, {}),
    billing: [...claims, ...appeals].map((x) => x.counts).reduce(merge, {}),
    payer: {}, standards: {},
  };
  const all = Object.values(by).reduce(merge, {});
  return {
    note, pastClean: past.cleanApproved, clinicians: Object.fromEntries(ctx.clinicians),
    rows: { cdi: cdi.map((x) => x.row), work: work.map((x) => x.row) as WorkRow[], claims: claims.map((x) => x.row) as Claim[], appeals: appeals.map((x) => x.row) },
    bySource: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, total(v)])) as Record<SourceId, number>,
    byType: all, total: total(all),
  };
}
