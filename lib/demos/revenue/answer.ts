/**
 * The shape of every answer the Revenue Context Assistant gives, offline or live: lines that each
 * cite passages, the "I don't know" cases with what is missing and who owns it, and the claims a
 * checker can score. Generic and grounded answers share this shape, so they can be compared.
 */
import { tokens } from "../../engine/types";
import type { ArrDef } from "./glossary";
import type { Cite, RevenueKB } from "./kb";
import { amountIn, day, usd } from "./rules";
import type { Deal, Risk } from "./book";
import type { SourceId } from "./types";

export type Mode = "generic" | "grounded";
export type LineKind = "lead" | "fact" | "risk" | "action" | "abstain" | "note" | "refusal";

export interface Line {
  text: string;
  kind: LineKind;
  cites: Cite[];
  /** Deals and reps the line is about, so a role filter can hide it. */
  opps?: string[];
  reps?: string[];
  /** Discount numbers: shown in full to Finance and the deal owner only. */
  discount?: { redacted: string };
  /** Short risk labels for compact surfaces. */
  chips?: string[];
  /** Findings the line states, e.g. "T1:OPP-101". */
  keys?: string[];
  /** For an "I don't know" line: the gap it is about. */
  topic?: string;
}

export interface Abstention { topic: string; missing: string; owner: string; team: string; cites: Cite[] }

/** What an answer asserts, in a form a checker can score without reading prose. */
export interface Claims {
  keys: string[];
  ids: string[];
  number: number | null;
  verdict: string | null;
  /** Topics it said "I don't know" about, and topics it answered without the data. */
  abstained: string[];
  guessed: string[];
  /** The ARR basis it used: an approved definition, "flagged" (said it is not settled) or "unflagged". */
  arr: ArrDef | "flagged" | "unflagged" | null;
  /** USD values it used per deal, the deals it added into totals, the close dates and ramp values it used. */
  usd: Record<string, number>;
  counted: string[];
  close: Record<string, string>;
  ramp: Record<string, number>;
  flags: { eb: string[]; discount: string[]; usage: string[]; dup: string[] };
}

export interface Answer {
  id: string;
  title: string;
  mode: Mode;
  lines: Line[];
  abstentions: Abstention[];
  claims: Claims;
  /** A table for surfaces that show one (email, web). */
  table?: { columns: string[]; rows: string[][] };
  /** Tokens sent to the model for this answer, against sending every source. */
  tokens: { sent: number; everything: number };
  sources: SourceId[];
  refused?: boolean;
  /** For a typed question: the question with rules it was matched to. */
  routedTo?: string;
  /** "offline" (rules) or "live" (rewritten by the AI, same facts and citations). */
  engine: "offline" | "live";
}

export const emptyClaims = (): Claims => ({
  keys: [], ids: [], number: null, verdict: null, abstained: [], guessed: [], arr: null,
  usd: {}, counted: [], close: {}, ramp: {}, flags: { eb: [], discount: [], usage: [], dup: [] },
});

export const L = (kind: LineKind, text: string, cites: Cite[], extra: Omit<Partial<Line>, "kind" | "text" | "cites"> = {}): Line => ({ kind, text, cites: dedupe(cites), ...extra });

export function dedupe(cites: Cite[]): Cite[] {
  const seen = new Set<string>();
  return cites.filter((c) => (seen.has(c.passage + c.quote) ? false : (seen.add(c.passage + c.quote), true)));
}

/** Put an answer together: claims collected from the lines, sources from the citations, token counts. */
export function finish(kb: RevenueKB, a: Omit<Answer, "sources" | "tokens" | "engine" | "claims"> & { claims: Partial<Claims> }, recall?: { lit: { id: string }[]; tokensSent: number; tokensEverything: number }): Answer {
  const claims = { ...emptyClaims(), ...a.claims };
  // An "I don't know" line belongs to the answer's only gap, unless it says which one.
  if (a.abstentions.length === 1) for (const l of a.lines) if (l.kind === "abstain" && !l.topic) l.topic = a.abstentions[0].topic;
  claims.keys = [...new Set([...(a.claims.keys ?? []), ...a.lines.flatMap((l) => l.keys ?? [])])];
  claims.abstained = [...new Set([...(a.claims.abstained ?? []), ...a.abstentions.map((x) => x.topic)])];
  const cited = new Set(a.lines.flatMap((l) => l.cites.map((c) => c.passage)).concat(a.abstentions.flatMap((x) => x.cites.map((c) => c.passage))));
  const sources = [...new Set([...cited].map((id) => kb.byId.get(id)!.source))];
  // What the assistant would send: the passages retrieval lit, plus any cited passage it did not.
  const lit = new Set(recall?.lit.map((l) => l.id) ?? []);
  const extra = [...cited].filter((id) => !lit.has(id)).reduce((n, id) => n + tokens(kb.byId.get(id)!.text), 0);
  const everything = recall?.tokensEverything ?? kb.passages.reduce((n, p) => n + tokens(p.text), 0);
  return { ...a, claims, sources, tokens: { sent: (recall?.tokensSent ?? 0) + extra, everything }, engine: "offline" };
}

// ------------------------------------------------------------------ plain-language risk lines
const CHIP: Record<string, string> = { T1: "Close date", T2: "Discount", T3: "No economic buyer", T4: "Duplicate", T5: "ARR definition", T6: "Stale", T7: "Usage drop", T8: "Currency", T9: "Forecast gap", T10: "Ramp" };
export const chipOf = (trap: string) => CHIP[trap] ?? trap;

/** One risk on one deal, in short sentences. */
export function riskText(r: Risk, d: Deal): string {
  const o = d.opp;
  switch (r.trap) {
    case "T1": return `The buyer's own words point to ${day(d.close)} at the earliest, not ${day(o.closeDate)}.`;
    case "T2": return `Quote v${o.quote!.version} is ${r.facts.quoted}% off. Only ${r.facts.approved}% is approved, and over 20% needs the ${r.facts.needs}.`;
    case "T3": return "It is in Commit, but no economic buyer has been met.";
    case "T4": return `It repeats ${d.dupOf} (${r.text.match(/\(([^)]+)\)/)?.[1] ?? "duplicate"}). Count it once.`;
    case "T6": return r.text.replace("Next step last updated", "The next step was last updated");
    case "T10": return `CRM uses the year-${r.text.match(/year-(\d+)/)?.[1] ?? "later"} value (${amountIn(o.amount, o.currency)}). This year is ${amountIn(d.value, o.currency)} (${usd(d.usd)}).`;
    default: return r.text;
  }
}
