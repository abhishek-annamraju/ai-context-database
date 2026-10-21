/**
 * Reads a buyer's request in plain words: what is being bought (a known category, or the
 * request's own words), how much and how often, where to, and which supplier it's about.
 */
import { CATEGORIES, SCORECARDS, SITES, type Cat, type Site } from "./acme";

export type Flow = "rfq" | "neg";
export type Per = "week" | "month" | "quarter" | "year";
export interface Request {
  text: string;
  cat: Cat | null;
  /** What is being bought: the category's name, or the request's own words for anything else. */
  item: string;
  qty: number | null;
  /** A unit given with the quantity (tonnes, kg, trips…); null when the quantity counts the items themselves. */
  unit: string | null;
  per: Per | null;
  months: number | null;
  sites: Site[];
  supplier: string | null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-word match, without lookbehind so it runs in every browser. */
export const hasPhrase = (text: string, p: string) => new RegExp(`(^|[^a-z0-9])${esc(p)}([^a-z0-9]|$)`).test(text);

const UNITS = "tonnes?|tons?|kg|kgs|trips|units|pieces|pcs|rolls|pallets|litres?|liters?";
const NOT_QTY = /^(months?|years?|weeks?|days?|ml|mm|micron|microns|%)$/i;
const PER_WORD: Record<string, Per> = { weekly: "week", monthly: "month", quarterly: "quarter", yearly: "year", annually: "year" };

function itemWords(text: string) {
  let s = text.trim().replace(/[.?!]+$/, "");
  s = s.replace(/^(please\s+)?(create|draft|write|prepare|make|build|generate|raise|issue|run|start)\s+(me\s+)?(an?\s+)?/i, "");
  s = s.replace(/^(rfq|rfp|rfi|rfx|request for (quotation|proposal)|tender|quotation|quote)s?\s*/i, "");
  const about = s.match(/\bsupplier\s+[a-k]\s+(?:for|on|over|about)\s+(.+)$/i);
  s = about ? about[1] : s.replace(/^for\s+/i, "");
  s = s.replace(new RegExp(`^(about\\s+)?\\d[\\d,]*(\\.\\d+)?\\s*(${UNITS})?\\s*((a|per|each|every)\\s+(week|month|quarter|year)\\s*)?(of\\s+)?`, "i"), "");
  s = s.split(/[,;]|\s+(?:for|to|from|delivered|delivery|at|in|with|by|monthly|quarterly|weekly)\s+/i)[0];
  return s.replace(/^(the|a|an)\s+/i, "").trim();
}

export function parseRequest(text: string): Request {
  const t = text.toLowerCase();
  const supplier = text.match(/\bsupplier\s+([a-k])\b/i)?.[1].toUpperCase() ?? null;
  let cat = Object.values(CATEGORIES).find((c) => c.triggers.some((w) => hasPhrase(t, w)))?.id ?? null;
  let item = itemWords(text);
  // "Renewal with Supplier B" alone is about what Supplier B supplies.
  if (!cat && supplier && SCORECARDS[supplier] && (!item || /^(renewal|negotiation|contract|price)/i.test(item))) cat = SCORECARDS[supplier].cat;
  if (cat) item = CATEGORIES[cat].item;

  const nums = [...text.matchAll(/(?:^|[\s(])(\d[\d,]*(?:\.\d+)?)\s*([a-z%]+)?/gi)];
  const q = nums.find((m) => !NOT_QTY.test(m[2] ?? ""));
  const unitWord = q?.[2]?.toLowerCase() ?? "";
  const unit = new RegExp(`^(${UNITS})$`).test(unitWord) ? unitWord.replace(/^tons?$|^tonne$/, "tonnes").replace(/^kgs$/, "kg") : null;
  const perM = text.match(/\b(?:a|per|each|every)\s+(week|month|quarter|year)\b/i)?.[1].toLowerCase() ?? text.match(/\b(weekly|monthly|quarterly|yearly|annually)\b/i)?.[1].toLowerCase();
  const per = perM ? (PER_WORD[perM] ?? (perM as Per)) : null;
  const monthsM = text.match(/\b(\d+)[\s-]*months?\b/i);
  const months = monthsM ? Number(monthsM[1]) : /\b(a|one) year\b|\b12-month\b|\bannual\b/i.test(text) ? 12 : null;
  const sites = (Object.keys(SITES) as Site[]).filter((s) => SITES[s].re.test(text));
  return { text, cat, item: item || "this item", qty: q ? Number(q[1].replace(/,/g, "")) : null, unit, per, months, sites, supplier };
}
