/**
 * Acme Foods Pvt Ltd: the sample company behind /procurement-demo. Everything here is synthetic:
 * a fictional mid-size Indian food manufacturer and Suppliers A to K. The documents themselves
 * live in content/procurement/acme-foods; this file is what the context database learned from
 * them: facts, each tied to the exact passage it came from (`quote`), and the structured values
 * the drafts are built from, each pointing back at its fact. The two CSVs (price history and
 * invoices) are read row by row at load time instead (lib/procurement/kb.ts).
 */

export type DocId = "plan" | "policy" | "payment" | "rfq1" | "rfq2" | "rfq3" | "contractB" | "contractC" | "scorecards" | "prices" | "invoices";
export interface Doc { id: DocId; file: string; title: string; short: string; kind: string; icon: string }

/** `short` is how a citation names the document. */
export const DOCS: Doc[] = [
  { id: "plan", file: "annual-procurement-plan-fy27.md", title: "Annual Procurement Plan FY27", short: "Annual Plan", kind: "Plan", icon: "🗓️" },
  { id: "policy", file: "procurement-policy.md", title: "Procurement Policy", short: "Procurement Policy", kind: "Policy", icon: "📜" },
  { id: "payment", file: "payment-terms-policy.md", title: "Payment Terms Policy", short: "Payment Policy", kind: "Policy", icon: "💳" },
  { id: "rfq1", file: "rfq-1-packaging-film.md", title: "RFQ-2025-009: BOPP packaging film", short: "Past RFQ #1", kind: "Past RFQ", icon: "🎞️" },
  { id: "rfq2", file: "rfq-2-corrugated-boxes.md", title: "RFQ-2026-002: Corrugated boxes", short: "Past RFQ #2", kind: "Past RFQ", icon: "📦" },
  { id: "rfq3", file: "rfq-3-cold-chain.md", title: "RFQ-2025-011: Cold-chain transport", short: "Past RFQ #3", kind: "Past RFQ", icon: "🚚" },
  { id: "contractB", file: "contract-supplier-b-film.md", title: "Supply Agreement: Supplier B, film", short: "Contract: Supplier B", kind: "Contract", icon: "✍️" },
  { id: "contractC", file: "contract-supplier-c-boxes.md", title: "Supply Agreement: Supplier C, boxes", short: "Contract: Supplier C", kind: "Contract", icon: "✍️" },
  { id: "scorecards", file: "supplier-scorecards.md", title: "Supplier Scorecards Q2 FY27", short: "Scorecards", kind: "Scorecard", icon: "📊" },
  { id: "prices", file: "price-history.csv", title: "Price history, 12 months", short: "Price History", kind: "CSV", icon: "📈" },
  { id: "invoices", file: "invoices.csv", title: "Supplier invoices", short: "Invoices", kind: "CSV", icon: "🧾" },
];
export const docOf = (id: DocId) => DOCS.find((d) => d.id === id)!;

/** The six areas of the procurement knowledge model (Step 2). */
export type Area = "policy" | "supplier" | "category" | "contract" | "price" | "event";
export const AREAS: { id: Area; label: string; icon: string; tint: string }[] = [
  { id: "policy", label: "Policies & approvals", icon: "📜", tint: "indigo" },
  { id: "supplier", label: "Suppliers", icon: "🤝", tint: "teal" },
  { id: "category", label: "Categories & specs", icon: "🏷️", tint: "violet" },
  { id: "contract", label: "Contracts & clauses", icon: "✍️", tint: "amber" },
  { id: "price", label: "Prices & invoices", icon: "📈", tint: "cyan" },
  { id: "event", label: "Past RFQs & awards", icon: "🗂️", tint: "rose" },
];

export type Cat = "film" | "boxes" | "cold";

/** A fact the context database learned: a short label, and the exact passage it came from. `key` facts show on the document cards. */
export interface FactDef { id: string; doc: DocId; quote: string; label: string; area: Area; cat?: Cat; key?: boolean }

const f = (id: string, doc: DocId, area: Area, label: string, quote: string, more: Partial<FactDef> = {}): FactDef => ({ id, doc, area, label, quote, ...more });

export const FACTS: FactDef[] = [
  // Annual Procurement Plan FY27
  f("plan.scope", "plan", "policy", "Five planned categories; anything else is unplanned", "This plan covers five categories: packaging film, corrugated boxes, cold-chain logistics, edible oils, and spices and seasonings. Anything else is an unplanned purchase."),
  f("plan.film", "plan", "category", "Film: Rs 4.40 crore for 240 tonnes", "| BOPP packaging film | Rs 4.40 crore | 240 tonnes | Renew the Supplier B contract (ends 31 Dec 2026) in Q3 | Packaging buyer |", { cat: "film", key: true }),
  f("plan.boxes", "plan", "category", "Boxes: Rs 1.50 crore for 540,000 boxes", "| Corrugated boxes | Rs 1.50 crore | 540,000 boxes | RFQ for the Pune plant in Q3 (Supplier C contract ends 31 Jan 2027) | Packaging buyer |", { cat: "boxes", key: true }),
  f("plan.cold", "plan", "category", "Cold chain: Rs 2.10 crore for 4,200 trips", "| Cold-chain logistics | Rs 2.10 crore | 4,200 trips | Renew the Supplier E rate contract in Q4 | Logistics buyer |", { cat: "cold" }),
  f("plan.otif", "plan", "policy", "Target: 95% OTIF for packaging suppliers", "Bring every packaging supplier to at least 95% on-time, in-full delivery."),

  // Procurement Policy
  f("pol.approval", "policy", "policy", "Above Rs 1 crore: CFO approves", "- Up to Rs 5 lakh: category buyer.\n- Rs 5 lakh to Rs 50 lakh: Procurement Manager.\n- Rs 50 lakh to Rs 1 crore: Head of Procurement.\n- Above Rs 1 crore: CFO."),
  f("pol.unplanned", "policy", "policy", "Unplanned or 10%+ over plan: CFO sign-off", "Any purchase that is not in the Annual Procurement Plan, or that is more than 10% above its planned budget, also needs CFO sign-off."),
  f("pol.quotes", "policy", "policy", "Above Rs 5 lakh: at least 3 quotes", "Purchases above Rs 5 lakh need at least 3 written quotes from qualified suppliers.", { key: true }),
  f("pol.qualified", "policy", "policy", "Qualified: approved list and passed last audit", "A qualified supplier is on the Approved Supplier List and passed its most recent audit."),
  f("pol.failed", "policy", "policy", "Failed last audit: not invited until re-audit", "A supplier that failed its most recent audit must not be invited to any RFQ until it passes a re-audit.", { key: true }),
  f("pol.eval", "policy", "policy", "Scoring: price 50, quality 25, delivery 15, sustainability 10", "RFQs are scored on price (50%), quality (25%), delivery (15%) and sustainability (10%)."),
  f("pol.coc", "policy", "policy", "Every RFQ: Code of Conduct and sustainability declaration", "Every RFQ includes the Supplier Code of Conduct and asks for a signed sustainability declaration."),
  f("pol.sus.boxes", "policy", "category", "Boxes: 70% recycled fibre, FSC kraft", "Corrugated boxes: at least 70% recycled fibre and FSC-certified kraft paper.", { cat: "boxes" }),
  f("pol.sus.film", "policy", "category", "Film: recyclable mono-material where possible", "Packaging film: recyclable mono-material film wherever it meets the food-safety spec.", { cat: "film" }),
  f("pol.sus.cold", "policy", "category", "Reefers: low-GWP refrigerants only", "Refrigerated transport: reefer units must use low-GWP refrigerants (R-404A is not accepted).", { cat: "cold" }),
  f("pol.food", "policy", "policy", "Food contact: migration certificate every batch", "Food-contact packaging needs a migration test certificate for every batch and food-grade inks."),
  f("pol.index", "policy", "policy", "12+ month contracts: index-linked price, capped", "Supply contracts of 12 months or longer include a price adjustment clause linked to a published index, with a cap on each revision."),

  // Payment Terms Policy
  f("pay.std", "payment", "policy", "Standard terms: 60 days", "Our standard payment term is 60 days from the date of a valid invoice.", { key: true }),
  f("pay.msme", "payment", "policy", "MSME suppliers: 45 days", "Suppliers registered as micro or small enterprises (MSME) are paid within 45 days of a valid invoice.", { key: true }),
  f("pay.early", "payment", "policy", "Pay early only for a 1%+ discount", "Finance may approve paying earlier than the standard term only for a discount of at least 1% for payment within 30 days."),
  f("pay.noshort", "payment", "policy", "Never trade payment days for price", "Do not offer shorter payment terms in exchange for a lower price without Finance approval."),

  // Past RFQ #1: packaging film
  f("rfq1.spec", "rfq1", "category", "Film spec: 20 micron heat-sealable BOPP", "220 tonnes a year of 20 micron heat-sealable BOPP film, food-contact grade, delivered to the Pune and Nashik plants.", { cat: "film" }),
  f("rfq1.bidA", "rfq1", "supplier", "Supplier A bid Rs 179/kg, max 6 t a month", "| Supplier A | 179 | Capacity limited to 6 tonnes a month |", { cat: "film" }),
  f("rfq1.bidB", "rfq1", "supplier", "Supplier B bid Rs 182/kg", "| Supplier B | 182 | Can supply the full volume |", { cat: "film" }),
  f("rfq1.bidH", "rfq1", "supplier", "Supplier H disqualified: no migration certificate", "| Supplier H | 188 | Disqualified: no food-contact migration certificate |", { cat: "film" }),
  f("rfq1.award", "rfq1", "event", "Split award: B 70% at Rs 182, A 30% at Rs 179", "Split award from 1 January 2026: Supplier B 70% of volume at Rs 182/kg, Supplier A 30% at Rs 179/kg.", { cat: "film", key: true }),
  f("rfq1.notes", "rfq1", "event", "B gave free buffer stock and 1% early-pay discount", "In the final round, Supplier B agreed to hold 2 weeks of buffer stock at no charge and to give a 1% discount for payment within 30 days.", { cat: "film", key: true }),

  // Past RFQ #2: corrugated boxes
  f("rfq2.spec", "rfq2", "category", "Box spec: 5-ply, 14 kg/cm², food-grade inks", "5-ply corrugated box, 400 × 300 × 250 mm, bursting strength 14 kg/cm², printed with food-grade water-based inks.", { cat: "boxes", key: true }),
  f("rfq2.bidC", "rfq2", "supplier", "Supplier C bid Rs 26.80, scored 88", "| Supplier C | 26.80 | 88 | Incumbent |", { cat: "boxes" }),
  f("rfq2.bidD", "rfq2", "supplier", "Supplier D bid Rs 25.90, scored 74", "| Supplier D | 25.90 | 74 | Lowest price; weaker quality and delivery |", { cat: "boxes" }),
  f("rfq2.bidF", "rfq2", "supplier", "Supplier F bid Rs 27.30, scored 81", "| Supplier F | 27.30 | 81 | New bidder |", { cat: "boxes" }),
  f("rfq2.bidG", "rfq2", "supplier", "Supplier G bid Rs 27.90, scored 79", "| Supplier G | 27.90 | 79 | New bidder |", { cat: "boxes" }),
  f("rfq2.asl", "rfq2", "supplier", "All four bidders were on the approved list", "All four bidders were on the Approved Supplier List when the RFQ closed.", { cat: "boxes" }),
  f("rfq2.award", "rfq2", "event", "Won by Supplier C at Rs 26.80 a box", "Awarded to Supplier C at Rs 26.80 per box for 12 months from 1 February 2026.", { cat: "boxes", key: true }),

  // Past RFQ #3: cold-chain transport
  f("rfq3.spec", "rfq3", "category", "Reefer spec: 10 t trucks at 2–8 °C, Pune to Mumbai DC", "Refrigerated transport from the Pune plant to the Mumbai distribution centre (Bhiwandi): about 350 trips a month in 10-tonne reefer trucks, held at 2–8 °C.", { cat: "cold" }),
  f("rfq3.temp", "rfq3", "category", "Logged every 5 min; over 8 °C for 30 min = rejected", "Temperature is logged every 5 minutes. A load held above 8 °C for more than 30 minutes is rejected at the carrier's cost.", { cat: "cold" }),
  f("rfq3.bidE", "rfq3", "supplier", "Supplier E bid Rs 4,950 a trip", "| Supplier E | 4,950 | Fleet uses R-452A refrigerant |", { cat: "cold" }),
  f("rfq3.bidJ", "rfq3", "supplier", "Supplier J barred: R-404A refrigerant", "| Supplier J | 4,700 | Disqualified: fleet uses R-404A refrigerant |", { cat: "cold", key: true }),
  f("rfq3.bidK", "rfq3", "supplier", "Supplier K bid Rs 5,400 a trip", "| Supplier K | 5,400 | Fleet uses R-452A refrigerant |", { cat: "cold" }),
  f("rfq3.award", "rfq3", "event", "Won by Supplier E at Rs 4,950 a trip", "Rate contract awarded to Supplier E at Rs 4,950 per trip for 12 months from 1 January 2026.", { cat: "cold", key: true }),

  // Contract: Supplier B, film
  f("cb.term", "contractB", "contract", "Ends 31 Dec 2026; 60 days' notice", "1 January 2026 to 31 December 2026. Either party may decline to renew by giving 60 days' written notice before the end date.", { cat: "film" }),
  f("cb.price", "contractB", "contract", "Rs 182 per kg, delivered", "Rs 182 per kg, delivered to the Pune and Nashik plants.", { cat: "film" }),
  f("cb.adjust", "contractB", "contract", "Resin index up 5%+: revise by at most 3%", "Either party may request a price revision once a quarter, only if the published BOPP resin index has moved more than 5% from its November 2025 value. Each revision is capped at 3%.", { cat: "film", key: true }),
  f("cb.pay", "contractB", "contract", "60 days; 1% off for payment in 30", "60 days from a valid invoice, with a 1% discount for payment within 30 days.", { cat: "film" }),
  f("cb.sla", "contractB", "contract", "SLA: 95% OTIF, at most 1% lots rejected", "On-time, in-full delivery (OTIF) of at least 95% each month. Rejected lots must not exceed 1% of lots delivered.", { cat: "film" }),
  f("cb.penalty", "contractB", "contract", "OTIF under 90% two months: move 30% of volume", "Late delivery: 1% of the delayed order value for each week of delay, up to 5%. If OTIF is below 90% for two months in a row, Acme Foods may move up to 30% of the volume to another approved supplier.", { cat: "film", key: true }),
  f("cb.buffer", "contractB", "contract", "2 weeks' buffer stock at no charge", "The supplier holds 2 weeks of stock (about 10 tonnes) at its own warehouse at no charge.", { cat: "film" }),

  // Contract: Supplier C, boxes
  f("cc.term", "contractC", "contract", "Runs to 31 Jan 2027", "1 February 2026 to 31 January 2027.", { cat: "boxes" }),
  f("cc.price", "contractC", "contract", "Rs 26.80 per box at signing", "Rs 26.80 per box (5-ply, 400 × 300 × 250 mm), delivered to the Pune plant.", { cat: "boxes" }),
  f("cc.adjust", "contractC", "contract", "Kraft paper index, up to ±5% a quarter", "The price is firm for the first 3 months. After that it may be revised once a quarter in line with the kraft paper index, by no more than 5% up or down per revision.", { cat: "boxes", key: true }),
  f("cc.amend", "contractC", "contract", "Revised to Rs 27.50 a box from 1 May 2026", "Amendment 1 (1 May 2026): price revised to Rs 27.50 per box under this clause.", { cat: "boxes", key: true }),
  f("cc.pay", "contractC", "contract", "45 days: Supplier C is an MSME", "45 days from a valid invoice (Supplier C is a registered MSME).", { cat: "boxes" }),
  f("cc.sla", "contractC", "contract", "SLA: 95% OTIF, delivery within 48 h", "OTIF of at least 95%, with delivery within 48 hours of each call-off.", { cat: "boxes" }),
  f("cc.penalty", "contractC", "contract", "Late: 0.5% a day, up to 5%", "Late delivery: 0.5% of the order value per day of delay, up to 5%. Rejected lots are replaced within 48 hours at the supplier's cost.", { cat: "boxes" }),
  f("cc.sus", "contractC", "contract", "70% recycled fibre, declared quarterly", "At least 70% recycled fibre and FSC-certified kraft paper, declared every quarter.", { cat: "boxes" }),

  // Supplier scorecards
  f("sc.A", "scorecards", "supplier", "Supplier A: 98.6% quality, 96% OTIF, passed", "| Supplier A | Packaging film | 98.6% | 96% | Jan 2026 | Passed | No | Approved |", { cat: "film" }),
  f("sc.B", "scorecards", "supplier", "Supplier B: 97.4% quality, 88% OTIF", "| Supplier B | Packaging film | 97.4% | 88% | Feb 2026 | Passed with 2 minor observations | No | Approved |", { cat: "film" }),
  f("sc.C", "scorecards", "supplier", "Supplier C: 98.9% quality, 97% OTIF, MSME", "| Supplier C | Corrugated boxes | 98.9% | 97% | Dec 2025 | Passed | Yes | Approved |", { cat: "boxes" }),
  f("sc.D", "scorecards", "supplier", "Supplier D failed its Aug 2026 audit", "| Supplier D | Corrugated boxes | 93.0% | 84% | Aug 2026 | Failed: food-contact hygiene | Yes | Suspended until a re-audit (not before Jan 2027) |", { cat: "boxes", key: true }),
  f("sc.E", "scorecards", "supplier", "Supplier E: 95% on time, passed, MSME", "| Supplier E | Cold-chain logistics | 99.1% | 95% | Mar 2026 | Passed | Yes | Approved |", { cat: "cold" }),
  f("sc.B.otif", "scorecards", "supplier", "Supplier B OTIF: 88%, 87%, 89%", "Supplier B's monthly OTIF was 88% in July, 87% in August and 89% in September 2026.", { cat: "film", key: true }),
  f("sc.E.temp", "scorecards", "supplier", "Supplier E: 2 temperature excursions", "Supplier E had 2 temperature excursions this quarter; both loads were replaced at its cost.", { cat: "cold" }),
];

// ------------------------------------------------------------------ structured knowledge

export interface Supplier {
  id: string; cat: Cat; quality: number; otif: number; auditWhen: string; audit: string; passed: boolean; msme: boolean; status: string; fact: string;
  /** Monthly OTIF, when the scorecard notes it. */
  otifMonths?: { label: string; values: number[]; fact: string };
  note?: { text: string; fact: string };
}

export const SCORECARDS: Record<string, Supplier> = {
  A: { id: "A", cat: "film", quality: 98.6, otif: 96, auditWhen: "Jan 2026", audit: "passed", passed: true, msme: false, status: "Approved", fact: "sc.A" },
  B: { id: "B", cat: "film", quality: 97.4, otif: 88, auditWhen: "Feb 2026", audit: "passed with 2 minor observations", passed: true, msme: false, status: "Approved", fact: "sc.B", otifMonths: { label: "Jul–Sep", values: [88, 87, 89], fact: "sc.B.otif" } },
  C: { id: "C", cat: "boxes", quality: 98.9, otif: 97, auditWhen: "Dec 2025", audit: "passed", passed: true, msme: true, status: "Approved", fact: "sc.C" },
  D: { id: "D", cat: "boxes", quality: 93.0, otif: 84, auditWhen: "Aug 2026", audit: "failed (food-contact hygiene)", passed: false, msme: true, status: "Suspended", fact: "sc.D" },
  E: { id: "E", cat: "cold", quality: 99.1, otif: 95, auditWhen: "Mar 2026", audit: "passed", passed: true, msme: true, status: "Approved", fact: "sc.E", note: { text: "2 temperature excursions this quarter", fact: "sc.E.temp" } },
};

export interface Bid { sup: string; price: number; score?: number; note?: string; disqualified?: string; fact: string }
export interface PastRfq {
  doc: DocId; code: string;
  spec: { text: string; fact: string };
  bids: Bid[];
  /** `share`: the winner's share of volume, when the award was split. */
  award: { sup: string; price: number; from: string; months: number; share?: number; fact: string };
  /** Facts that say every bidder was on the Approved Supplier List at the time. */
  listed?: string;
  concessions?: { sup: string; text: string; fact: string };
}

export interface Contract {
  doc: DocId; sup: string; code: string;
  end: string; notice?: { days: number; by: string }; termFact: string;
  price: number; priceFact: string;
  amended?: { price: number; from: string; fact: string };
  adjust: { index: string; text: string; cap: number; fact: string };
  payment: { days: number; early?: string; fact: string };
  sla: { otif: number; rejects?: number; fact: string };
  penalty: { text: string; move?: { below: number; share: number }; fact: string };
  buffer?: { text: string; fact: string };
}

export interface Category {
  id: Cat; label: string; item: string; unit: string; units: string;
  /** Words in a request that mean this category. */
  triggers: string[];
  /** The item's name in price-history.csv. */
  series: string;
  plan: { budget: number; volume: number; fact: string };
  sustain: { text: string; fact: string };
  /** The index a new contract would follow, when there is no contract to copy the clause from. */
  index: string;
  foodContact: boolean;
  /** Service terms that go into an RFQ beside the spec (cold chain: temperature). */
  service?: { text: string; fact: string };
  rfq: PastRfq;
  contracts: Contract[];
}

export const CATEGORIES: Record<Cat, Category> = {
  film: {
    id: "film", label: "BOPP packaging film", item: "packaging film", unit: "kg", units: "tonnes",
    triggers: ["bopp", "packaging film", "film", "films", "laminate"],
    series: "BOPP film 20 micron",
    plan: { budget: 4.4e7, volume: 240, fact: "plan.film" },
    sustain: { text: "recyclable mono-material film wherever it meets the food-safety spec", fact: "pol.sus.film" },
    index: "BOPP resin index",
    foodContact: true,
    rfq: {
      doc: "rfq1", code: "RFQ-2025-009",
      spec: { text: "20 micron heat-sealable BOPP film, food-contact grade", fact: "rfq1.spec" },
      bids: [
        { sup: "A", price: 179, note: "up to 6 tonnes a month", fact: "rfq1.bidA" },
        { sup: "B", price: 182, fact: "rfq1.bidB" },
        { sup: "H", price: 188, disqualified: "no food-contact migration certificate", fact: "rfq1.bidH" },
      ],
      award: { sup: "B", price: 182, from: "1 Jan 2026", months: 12, share: 70, fact: "rfq1.award" },
      concessions: { sup: "B", text: "2 weeks of free buffer stock and a 1% discount for payment within 30 days", fact: "rfq1.notes" },
    },
    contracts: [{
      doc: "contractB", sup: "B", code: "ACME-PKG-2026-03",
      end: "31 Dec 2026", notice: { days: 60, by: "1 Nov 2026" }, termFact: "cb.term",
      price: 182, priceFact: "cb.price",
      adjust: { index: "BOPP resin index", text: "once a quarter, only if the BOPP resin index moves more than 5%; capped at 3%", cap: 3, fact: "cb.adjust" },
      payment: { days: 60, early: "1% discount for payment within 30 days", fact: "cb.pay" },
      sla: { otif: 95, rejects: 1, fact: "cb.sla" },
      penalty: { text: "1% of the late order per week, up to 5%", move: { below: 90, share: 30 }, fact: "cb.penalty" },
      buffer: { text: "2 weeks of stock at no charge", fact: "cb.buffer" },
    }],
  },
  boxes: {
    id: "boxes", label: "Corrugated boxes", item: "corrugated boxes", unit: "box", units: "boxes",
    triggers: ["corrugated", "carton", "cartons", "box", "boxes", "shipper", "shippers"],
    series: "Corrugated box 5-ply",
    plan: { budget: 1.5e7, volume: 540000, fact: "plan.boxes" },
    sustain: { text: "at least 70% recycled fibre and FSC-certified kraft paper", fact: "pol.sus.boxes" },
    index: "kraft paper index",
    foodContact: true,
    rfq: {
      doc: "rfq2", code: "RFQ-2026-002",
      spec: { text: "5-ply, 400 × 300 × 250 mm, 14 kg/cm² bursting strength, food-grade water-based inks", fact: "rfq2.spec" },
      bids: [
        { sup: "C", price: 26.8, score: 88, fact: "rfq2.bidC" },
        { sup: "D", price: 25.9, score: 74, fact: "rfq2.bidD" },
        { sup: "F", price: 27.3, score: 81, fact: "rfq2.bidF" },
        { sup: "G", price: 27.9, score: 79, fact: "rfq2.bidG" },
      ],
      award: { sup: "C", price: 26.8, from: "1 Feb 2026", months: 12, fact: "rfq2.award" },
      listed: "rfq2.asl",
    },
    contracts: [{
      doc: "contractC", sup: "C", code: "ACME-PKG-2026-05",
      end: "31 Jan 2027", termFact: "cc.term",
      price: 26.8, priceFact: "cc.price",
      amended: { price: 27.5, from: "1 May 2026", fact: "cc.amend" },
      adjust: { index: "kraft paper index", text: "firm for 3 months, then revised quarterly with the kraft paper index, by up to 5% up or down", cap: 5, fact: "cc.adjust" },
      payment: { days: 45, fact: "cc.pay" },
      sla: { otif: 95, fact: "cc.sla" },
      penalty: { text: "0.5% of the order a day late, up to 5%", fact: "cc.penalty" },
    }],
  },
  cold: {
    id: "cold", label: "Cold-chain logistics", item: "cold-chain transport", unit: "trip", units: "trips",
    triggers: ["cold-chain", "cold chain", "refrigerated", "reefer", "reefers", "cold storage", "temperature-controlled"],
    series: "Reefer trip Pune to Mumbai DC",
    plan: { budget: 2.1e7, volume: 4200, fact: "plan.cold" },
    sustain: { text: "reefer units on low-GWP refrigerants (no R-404A)", fact: "pol.sus.cold" },
    index: "diesel price index",
    foodContact: false,
    service: { text: "Temperature logged every 5 minutes; a load above 8 °C for more than 30 minutes is rejected at the carrier's cost", fact: "rfq3.temp" },
    rfq: {
      doc: "rfq3", code: "RFQ-2025-011",
      spec: { text: "10-tonne reefer trucks held at 2–8 °C, Pune plant to Mumbai DC", fact: "rfq3.spec" },
      bids: [
        { sup: "E", price: 4950, fact: "rfq3.bidE" },
        { sup: "J", price: 4700, disqualified: "its fleet uses R-404A refrigerant", fact: "rfq3.bidJ" },
        { sup: "K", price: 5400, fact: "rfq3.bidK" },
      ],
      award: { sup: "E", price: 4950, from: "1 Jan 2026", months: 12, fact: "rfq3.award" },
    },
    contracts: [],
  },
};

/** Company-wide rules the drafts apply, each pointing at its fact. */
export const POLICY = {
  approvals: [
    { upTo: 5e5, who: "the category buyer" },
    { upTo: 50e5, who: "the Procurement Manager" },
    { upTo: 1e7, who: "the Head of Procurement" },
    { upTo: Infinity, who: "the CFO" },
  ],
  approvalFact: "pol.approval",
  unplanned: { overPct: 10, fact: "pol.unplanned" },
  quotes: { above: 5e5, min: 3, fact: "pol.quotes" },
  qualifiedFact: "pol.qualified",
  failedFact: "pol.failed",
  evaluation: { text: "price 50%, quality 25%, delivery 15%, sustainability 10%", fact: "pol.eval" },
  cocFact: "pol.coc",
  food: { text: "a migration test certificate with every batch, and food-grade inks", fact: "pol.food" },
  index: { minMonths: 12, fact: "pol.index" },
  payment: { std: 60, stdFact: "pay.std", msme: 45, msmeFact: "pay.msme", earlyFact: "pay.early", noShortFact: "pay.noshort" },
  planScopeFact: "plan.scope",
  otifTarget: { pct: 95, fact: "plan.otif" },
} as const;

export const SITES = {
  pune: { re: /\bpune\b/i, label: "the Pune plant", plain: "Pune" },
  nashik: { re: /\bnashik\b/i, label: "the Nashik plant", plain: "Nashik" },
  mumbai: { re: /\b(mumbai|bhiwandi)\b/i, label: "the Mumbai DC", plain: "Mumbai" },
} as const;
export type Site = keyof typeof SITES;

/** Where the documents live (Step 3): each system with its connector, like the app's Sources page. */
export interface SourceSystem { id: string; name: string; icon: string; kind: string; connector: string; status: "Connected" | "Streaming"; sync: string; docs: DocId[] }
export const SYSTEMS: SourceSystem[] = [
  { id: "contracts", name: "Contract repository", icon: "🗄️", kind: "Drive", connector: "OAuth", status: "Connected", sync: "Synced 2 h ago", docs: ["contractB", "contractC"] },
  { id: "policies", name: "Policy library", icon: "📚", kind: "Wiki", connector: "OAuth", status: "Connected", sync: "Synced today", docs: ["policy", "payment"] },
  { id: "sourcing", name: "Sourcing tool", icon: "🗂️", kind: "App", connector: "API", status: "Connected", sync: "Synced 1 h ago", docs: ["plan", "rfq1", "rfq2", "rfq3"] },
  { id: "suppliers", name: "Supplier portal", icon: "🤝", kind: "App", connector: "API", status: "Connected", sync: "Synced today", docs: ["scorecards"] },
  { id: "erp", name: "ERP: accounts payable", icon: "🧾", kind: "ERP", connector: "JDBC", status: "Connected", sync: "Synced 15 min ago", docs: ["invoices"] },
  { id: "market", name: "Market price feed", icon: "📈", kind: "Live feed", connector: "Webhook", status: "Streaming", sync: "Monthly spot quotes", docs: ["prices"] },
];
