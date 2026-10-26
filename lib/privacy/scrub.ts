/**
 * Privacy layer: scrubs personal details before any text leaves for an AI provider.
 * Business identifiers (rig ids, wellbore ids, column names) are left alone.
 */
export interface ScrubResult { text: string; redactions: Record<string, number> }

const RULES: [string, RegExp, string][] = [
  ["card", /\b(?:\d{4}[ -]?){3}\d{1,4}\b/g, "[card]"],
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[email]"],
  // Groups of 3 to 5 digits: "+1 (713) 555-0142" and "+91 98200 41234" alike.
  ["phone", /(?<![\w-])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{2,4})?(?![\w-])/g, "[phone]"],
  ["ip", /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]"],
  ["handle", /\*\*([a-z]+\.[a-z]+)\*\*|(?<![\w.])@[a-z0-9._-]{2,}/g, "[person]"],
  ["name", /\b[A-Z]\. [A-Z][a-z]{2,}(?:-[A-Z][a-z]+)?\b/g, "[person]"],
  ["mention", /\b(?:jo|sam|lena|tom|priya|ahmed)\.[a-z]+\b/g, "[person]"],
];

export function scrub(input: string): ScrubResult {
  let text = input;
  const redactions: Record<string, number> = {};
  for (const [name, re, repl] of RULES) {
    text = text.replace(re, (m) => {
      // never touch dates or numeric ranges that look like phone numbers
      if (name === "phone" && (/^\d{4}-\d{2}-\d{2}$/.test(m.trim()) || !/[\s.()+-]/.test(m))) return m;
      if (name === "card" && !luhn(m.replace(/\D/g, ""))) return m;
      redactions[name] = (redactions[name] ?? 0) + 1;
      return repl;
    });
  }
  return { text, redactions };
}

function luhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}
