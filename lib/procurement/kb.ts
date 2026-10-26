/**
 * The procurement context database for the sample company: every fact with its exact span in its
 * source document, the CSVs read row by row (price history and invoices), and the same fragment
 * memory the app's retrieval engine works on (through lib/demos/factStore). A request lights up
 * the facts it needs (term triggers, vectors, text, then two hops along links); company-wide
 * policy is always in mind. Runs in the browser and in tests alike: it never touches the database.
 */
import type { Lit } from "../engine/retrieve";
import type { Memory } from "../engine/store";
import { memoryOf, recallFacts, type StoreFact } from "../demos/factStore";
import { CATEGORIES, DOCS, FACTS, type Area, type Cat, type DocId, type FactDef } from "./acme";

export type Texts = Record<DocId, string>;
export interface Fact extends FactDef { span: { start: number; end: number } }
export interface PricePoint { month: string; price: number }
export interface Series { cat: Cat; item: string; unit: string; points: PricePoint[]; fact: string }
export interface Invoice { no: string; date: string; sup: string; item: string; qty: number; unit: string; price: number; amount: number; contractPrice: number; cat: Cat | null; fact: string }
export interface KB { texts: Texts; facts: Fact[]; byId: Map<string, Fact>; series: Partial<Record<Cat, Series>>; invoices: Invoice[]; memory: Memory }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-09" → "Sep 2026". */
export const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const catOfItem = (item: string) => (Object.values(CATEGORIES).find((c) => c.series === item)?.id ?? null);
const num = (s: string) => Number(s.replace(/,/g, ""));
const price = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2));

function rows(text: string) {
  const lines = text.split("\n");
  const head = lines[0].split(",");
  let at = lines[0].length + 1;
  return lines.slice(1).filter(Boolean).map((line) => {
    const start = at;
    at += line.length + 1;
    const cells = line.split(",");
    return { line, start, end: start + line.length, get: (col: string) => cells[head.indexOf(col)] };
  });
}

/** Price history: one fact per item, spanning its 12 rows. */
function readPrices(text: string) {
  const series: Partial<Record<Cat, Series>> = {};
  const facts: Fact[] = [];
  for (const r of rows(text)) {
    const cat = catOfItem(r.get("item"));
    if (!cat) continue;
    const s = (series[cat] ??= { cat, item: r.get("item"), unit: r.get("unit"), points: [], fact: `ph.${cat}` });
    s.points.push({ month: r.get("month"), price: num(r.get("market_price_rs")) });
    const fct = facts.find((x) => x.id === s.fact);
    if (fct) fct.span.end = r.end;
    else facts.push({ id: s.fact, doc: "prices", area: "price", cat, label: "", quote: "", key: true, span: { start: r.start, end: r.end } });
  }
  for (const fct of facts) {
    const s = series[fct.cat!]!;
    const first = s.points[0], last = s.points.at(-1)!;
    const peak = s.points.reduce((a, p) => (p.price > a.price ? p : a));
    fct.quote = text.slice(fct.span.start, fct.span.end);
    fct.label = `${CATEGORIES[s.cat].label}: Rs ${price(first.price)} → ${price(last.price)}/${s.unit}${peak !== last ? `, peak Rs ${price(peak.price)} in ${monthLabel(peak.month)}` : ""}`;
  }
  return { series, facts };
}

/** Invoices: one fact per row; a price above the contract's is called out. */
function readInvoices(text: string) {
  const invoices: Invoice[] = [];
  const facts: Fact[] = [];
  for (const r of rows(text)) {
    const inv: Invoice = {
      no: r.get("invoice_no"), date: r.get("date"), sup: r.get("supplier").replace(/^Supplier /, ""), item: r.get("item"),
      qty: num(r.get("quantity")), unit: r.get("unit"), price: num(r.get("unit_price_rs")), amount: num(r.get("amount_rs")),
      contractPrice: num(r.get("contract_price_rs")), cat: catOfItem(r.get("item")), fact: `inv.${r.get("invoice_no")}`,
    };
    invoices.push(inv);
    const over = inv.price > inv.contractPrice;
    facts.push({
      id: inv.fact, doc: "invoices", area: "price", cat: inv.cat ?? undefined, quote: r.line, span: { start: r.start, end: r.end },
      label: over ? `${inv.no}: billed Rs ${price(inv.price)}/${inv.unit}, contract Rs ${price(inv.contractPrice)}` : `${inv.no}: ${inv.qty.toLocaleString("en-US")} ${inv.unit === "kg" ? "kg" : `${inv.unit}s`} at Rs ${price(inv.price)}`,
      key: over || inv.date.startsWith("2026-09"),
    });
  }
  // Problems first on the document card.
  facts.sort((a, b) => Number(b.label.includes("contract")) - Number(a.label.includes("contract")));
  return { invoices, facts };
}

/** Words that light a fact up: its category's words and the suppliers it names. */
function triggersOf(fct: Pick<Fact, "cat" | "quote" | "area" | "doc">) {
  const t = new Set<string>();
  if (fct.cat) for (const w of CATEGORIES[fct.cat].triggers) t.add(w);
  for (const m of fct.quote.matchAll(/Supplier ([A-K])\b/g)) t.add(`supplier ${m[1].toLowerCase()}`);
  if (fct.doc === "payment") ["payment", "payment terms", "msme"].forEach((w) => t.add(w));
  return [...t];
}

const SECTION: Record<Area, string> = { policy: "policy", supplier: "suppliers", category: "categories", contract: "contracts", price: "prices", event: "events" };

/** A fact as the shared fact store sees it. Company-wide policy is always in mind; everything else is found by the request. */
function storeFact(fct: Fact): StoreFact {
  const triggers = triggersOf(fct);
  return {
    id: fct.id, title: fct.label, text: fct.quote, type: fct.area === "policy" ? "rule" : fct.area === "price" ? "value_set" : "tribal_fact",
    section: SECTION[fct.area], subject: fct.cat ?? "company", scope: fct.cat ?? null, triggers,
    // Facts about the same category or the same supplier are used together.
    groups: [fct.cat && `cat:${fct.cat}`, ...triggers.filter((w) => w.startsWith("supplier ")).map((w) => `sup:${w}`)].filter(Boolean) as string[],
    source: fct.doc, span: fct.span, trust: "A", alwaysOn: fct.area === "policy", owner: "Procurement",
  };
}

export function buildKB(texts: Texts): KB {
  const located: Fact[] = FACTS.map((d) => {
    const start = texts[d.doc].indexOf(d.quote);
    return { ...d, span: { start, end: start < 0 ? -1 : start + d.quote.length } };
  });
  const prices = readPrices(texts.prices);
  const invoices = readInvoices(texts.invoices);
  const facts = [...located, ...prices.facts, ...invoices.facts];
  return { texts, facts, byId: new Map(facts.map((x) => [x.id, x])), series: prices.series, invoices: invoices.invoices, memory: memoryOf(facts.map(storeFact)) };
}

/** The facts a request lights up, through the app's retrieval engine. */
export function recall(kb: KB, request: string): { lit: Lit[]; known: Set<string> } {
  const { lit, known } = recallFacts(kb.memory, request, [...new Set(request.toUpperCase().match(/SUPPLIER [A-K]\b/g) ?? [])]);
  return { lit, known };
}

export const docTitle = (id: DocId) => DOCS.find((d) => d.id === id)!.short;
