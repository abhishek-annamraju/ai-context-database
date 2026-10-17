/**
 * Lean text: a shorter version of a fragment that means the same thing.
 *
 * Acceptance rule: keep the lean version only if it still answers the same
 * auto-generated questions as the original and adds no new claims. Offline, the
 * "questions" are the checkable facts in the original (numbers, identifiers,
 * quoted values, named categories); each becomes "What is <fact>'s role here?"
 * and is answerable only if the fact survives. New facts in the lean text are
 * new claims.
 */

const FILLER: RegExp[] = [
  /\bplease\b,?\s*/gi,
  /\b(?:note that|in other words|basically|simply|actually|really)\b,?\s*/gi,
  /\(yes, this differs[^)]*\)/gi,
  /\b(?:it is|this is) (?:important|worth noting) (?:to note )?that\s*/gi,
  /\bin sql:\s*/gi,
  /\bmust be\b/gi,
];

export function strip(text: string): string {
  return text
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/(^|\s)\*(\S[^*]*\S)\*(?=\s|[.,;:]|$)/g, "$1$2")
    .replace(/^\s*[-*>]\s+/gm, "")
    .replace(/^\s*\d+(?:\.\d+)*\.?\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function compress(text: string): string {
  const rows = text.split("\n").filter((l) => l.trim().startsWith("|"));
  if (rows.length > 10) {
    const header = rows[0].split("|").map((c) => c.trim()).filter(Boolean);
    return `Table of ${rows.length - 2} rows: ${header.join(", ")}.`;
  }
  let s = strip(text);
  for (const re of FILLER) s = s.replace(re, (m) => (/must be/i.test(m) ? "is" : ""));
  s = s
    .replace(/\bdoes not\b/gi, "doesn't")
    .replace(/\bdo not\b/gi, "don't")
    .replace(/\bis not\b/gi, "isn't")
    .replace(/\s+—\s+/g, ": ")
    .replace(/\b(?:is|are) defined as\b/gi, "=")
    .replace(/\bin order to\b/gi, "to")
    .replace(/(^|[\s(])(?:the|a|an)\s+(?=[a-z])/g, "$1")
    .replace(/(^|\.\s+)(?:The|A|An)\s+/g, "$1")
    .replace(/\bfor example\b/gi, "e.g.")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
  return s;
}

/** Facts a reader could be asked about. */
export function facts(text: string): string[] {
  const s = strip(text);
  const out = new Set<string>();
  for (const m of s.matchAll(/\b\d[\d,]*(?:\.\d+)?\b/g)) out.add(m[0].replace(/,/g, ""));
  for (const m of s.matchAll(/\b[RW]-\d{2,3}(?:-[A-Z0-9]+)?\b/g)) out.add(m[0]);
  for (const m of s.matchAll(/\b[a-z]+_[a-z_]+\b/g)) out.add(m[0]);
  for (const m of s.matchAll(/'([^']{2,40})'/g)) out.add(m[1].toLowerCase());
  for (const m of s.matchAll(/\b(?:[A-Z][a-z]+(?:\s+(?:on|of)\s+|\s+)){1,3}[A-Z][a-z]+\b/g)) out.add(m[0].replace(/^(?:The|A|An|If|When|For|In|On)\s+/, "").toLowerCase());
  for (const w of ["not", "never", "only", "exclud", "includ", "null"]) if (new RegExp(`\\b${w}`, "i").test(s)) out.add(`#${w}`);
  return [...out];
}

export interface LeanCheck {
  accepted: boolean;
  questions: string[];
  missing: string[];
  added: string[];
  tokensOriginal: number;
  tokensLean: number;
}

const tok = (s: string) => Math.ceil(s.length / 4);

export function checkLean(original: string, lean: string): LeanCheck {
  const fo = facts(original);
  const fl = new Set(facts(lean).map((f) => f.toLowerCase()));
  const leanLower = strip(lean).toLowerCase();
  const present = (f: string) =>
    fl.has(f.toLowerCase()) || (f.startsWith("#") ? new RegExp(`\\b${f.slice(1)}`, "i").test(lean) || /n't\b/.test(lean) && f === "#not" : leanLower.includes(f.toLowerCase()));
  const missing = fo.filter((f) => !present(f));
  const foLower = new Set(fo.map((f) => f.toLowerCase()));
  const origLower = strip(original).toLowerCase();
  const added = [...fl].filter((f) => !foLower.has(f) && !origLower.includes(f.replace(/^#/, "")));
  const questions = fo.slice(0, 5).map((f) => (f.startsWith("#") ? `Does the rule say "${f.slice(1)}…"?` : `What does the text say about ${f}?`));
  return {
    accepted: missing.length === 0 && added.length === 0 && tok(lean) < tok(original),
    questions,
    missing,
    added,
    tokensOriginal: tok(original),
    tokensLean: tok(lean),
  };
}
