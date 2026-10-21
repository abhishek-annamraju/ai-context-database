/**
 * The side-by-side drafts for /procurement-demo, from the same request:
 *   generic   what an assistant writes with no company knowledge: sensible, but generic
 *   grounded  the same request plus the facts the request lit up in the context database
 * Every company-specific line of the grounded draft cites the facts it rests on, and where the
 * knowledge runs out it says "I don't know" instead of guessing.
 *
 * The company-fit score is worked out by rules from the full knowledge base, never by the
 * drafts themselves: both drafts state their claims (payment days, suppliers invited, price
 * clause…) and the same ten checks are applied to each.
 */
import { CATEGORIES, POLICY, SCORECARDS, SITES, type Bid, type Category, type Contract, type DocId, type Supplier } from "./acme";
import { monthLabel, recall, type Invoice, type KB, type Series } from "./kb";
import { parseRequest, type Flow, type Request } from "./request";

export interface Line {
  text: string;
  /** Fact ids this line rests on. */
  cites: string[];
  /** What the company knowledge changed, shown beside the line. */
  tag?: string;
  /** gap: "I don't know", the knowledge runs out · warn: a policy problem to fix before sending. */
  tone?: "gap" | "warn";
  /** Lines that answer the same point in both drafts share a pair id. */
  pair?: string;
}
export interface Section { title: string; lines: Line[] }
export interface Draft { title: string; sections: Section[] }
export interface Verdict { ok: boolean; note: string }
export interface Check { id: string; label: string; generic: Verdict; grounded: Verdict; facts: string[] }
export interface Outcome {
  flow: Flow;
  request: Request;
  generic: Draft;
  grounded: Draft;
  checks: Check[];
  score: { generic: number; grounded: number };
  /** Facts the grounded draft cites, and the documents they come from. */
  used: string[];
  docs: DocId[];
  /** How many facts the request lit up in retrieval. */
  lit: number;
}

// ------------------------------------------------------------------ wording helpers
const inr = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2));
const rs = (n: number) => `Rs ${inr(n)}`;
/** Rs 1.67 crore, Rs 72,800, Rs 14.4 lakh. */
export function money(n: number) {
  if (n >= 1e7) return `Rs ${(n / 1e7).toFixed(2)} crore`;
  if (n >= 1e5) return `Rs ${Number((n / 1e5).toFixed(1))} lakh`;
  return `Rs ${Math.round(n).toLocaleString("en-US")}`;
}
const count = (n: number) => n.toLocaleString("en-US");
const pct = (n: number) => `${Number(n.toFixed(1))}%`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const sup = (id: string) => `Supplier ${id}`;
const uniq = <T,>(xs: T[]) => [...new Set(xs)];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "1 Jan 2026" + 12 months → "31 Dec 2026". */
function endOf(from: string, months: number) {
  const [d, m, y] = from.split(" ");
  const end = new Date(Date.UTC(Number(y), MONTHS.indexOf(m) + months, Number(d) - 1));
  return `${end.getUTCDate()} ${MONTHS[end.getUTCMonth()]} ${end.getUTCFullYear()}`;
}

const line = (text: string, cites: string[] = [], more: Partial<Line> = {}): Line => ({ text, cites: uniq(cites.filter(Boolean)), ...more });
const section = (title: string, lines: (Line | null | false | undefined)[]): Section => ({ title, lines: lines.filter(Boolean) as Line[] });

/** "50,000 boxes a month for 12 months (600,000 boxes)". */
function quantity(req: Request, cat: Category | null) {
  if (req.qty == null) return { text: cat ? cat.label.toLowerCase() : req.item, total: null as number | null, months: req.months };
  const what = req.unit && req.unit !== cat?.units ? `${req.unit} of ${req.item}` : cat ? cat.units : req.item;
  const months = req.months ?? (req.per ? 12 : null);
  const per = { week: 52 / 12, month: 1, quarter: 1 / 3, year: 1 / 12 } as const;
  const total = req.per && months ? Math.round(req.qty * per[req.per] * months) : req.qty;
  const totalWhat = req.unit ?? (cat ? cat.units : req.item);
  const text = `${count(req.qty)} ${what}${req.per ? ` a ${req.per}` : ""}${req.per && months ? ` for ${months} months${req.months ? "" : " (assumed)"}` : !req.per && req.months ? ` over ${req.months} months` : ""}${total !== req.qty ? ` (${count(total)} ${totalWhat})` : ""}`;
  return { text, total, months };
}

function where(req: Request, plain: boolean) {
  const s = req.sites.map((x) => (plain ? SITES[x].plain : SITES[x].label));
  if (!s.length) return plain ? "your site" : "the site named in the order";
  if (req.cat === "cold" && req.sites.includes("pune") && req.sites.includes("mumbai")) return plain ? "Pune to Mumbai" : "from the Pune plant to the Mumbai DC";
  return `${plain || req.cat === "cold" ? "" : "delivered to "}${list(s)}`;
}

const PACKAGING = /\b(jar|jars|bottle|bottles|pouch|pouches|film|box|boxes|carton|cartons|lid|lids|cap|caps|tray|trays|container|containers|label|labels|wrap|wrapper|wrappers|can|cans|tub|tubs|packaging)\b/i;

// ------------------------------------------------------------------ RFQ: what the knowledge says
interface Invitee { id: string; sc: Supplier | null; bid: Bid | null }
interface RfqPlan {
  cat: Category | null;
  qty: ReturnType<typeof quantity>;
  spec: Line | null;
  safety: Line | null;
  invite: Invitee[];
  exclude: { id: string; line: Line }[];
  qualified: string[];
  unverified: string[];
  payment: number[];
  paymentLine: Line | null;
  adjust: { kind: "contract" | "policy" | "fixed"; required: boolean; line: Line };
  sustain: string[];
  sustainLine: Line | null;
  evaluation: Line | null;
  estimate: { annual: number; line: Line } | null;
  approver: { who: string; line: Line } | null;
  unplanned: Line | null;
  quotesNeeded: boolean | null;
}

function planRfq(req: Request, kb: KB, known: Set<string>): RfqPlan {
  const has = (id?: string) => !!id && known.has(id);
  const cat = req.cat ? CATEGORIES[req.cat] : null;
  const qty = quantity(req, cat);
  const rfq = cat?.rfq;

  const spec = rfq && has(rfq.spec.fact) ? line(`${cap(rfq.spec.text)}, as last awarded in ${rfq.code}.`, [rfq.spec.fact], { tag: "Reused the last awarded spec", pair: "spec" }) : null;
  const foodContact = cat ? cat.foodContact : PACKAGING.test(req.item);
  const safety = cat?.service && has(cat.service.fact)
    ? line(`${cat.service.text}.`, [cat.service.fact], { tag: "Temperature terms from the last award", pair: "safety" })
    : foodContact && has(POLICY.food.fact) ? line(`Food contact: ${POLICY.food.text}.`, [POLICY.food.fact], { tag: "Added the food-safety rule", pair: "safety" }) : null;

  // Suppliers: past bidders and scorecards in this category; anyone who failed an audit or was disqualified stays out.
  const bids = rfq ? rfq.bids.filter((b) => has(b.fact)) : [];
  const cards = Object.values(SCORECARDS).filter((s) => s.cat === cat?.id && has(s.fact));
  const invite: Invitee[] = [];
  const exclude: RfqPlan["exclude"] = [];
  for (const id of uniq([...bids.map((b) => b.sup), ...cards.map((s) => s.id)]).sort()) {
    const sc = cards.find((s) => s.id === id) ?? null, bid = bids.find((b) => b.sup === id) ?? null;
    if (sc && !sc.passed) exclude.push({ id, line: line(`Leave out ${sup(id)}: it failed its last audit (${sc.auditWhen}).`, [sc.fact, has(POLICY.failedFact) ? POLICY.failedFact : ""], { tag: `Excluded ${sup(id)}, failed last audit` }) });
    else if (bid?.disqualified) {
      const rule = cat!.id === "cold" ? cat!.sustain.fact : POLICY.food.fact;
      exclude.push({ id, line: line(`Leave out ${sup(id)}: ${bid.disqualified}.`, [bid.fact, has(rule) ? rule : ""], { tag: `Excluded ${sup(id)}, ${cat!.id === "cold" ? "banned refrigerant" : "no food certificate"}` }) });
    } else invite.push({ id, sc, bid });
  }
  // Incumbent first, then the best scorecards, then past bids by score.
  const rank = (x: Invitee) => (rfq?.award.sup === x.id ? 1000 : 0) + (x.sc?.passed ? 500 + x.sc.quality : 0) + (x.bid?.score ?? 0);
  invite.sort((a, b) => rank(b) - rank(a));
  const qualified = invite.filter((x) => x.sc?.passed && x.sc.status === "Approved").map((x) => x.id);
  const unverified = invite.filter((x) => !x.sc).map((x) => x.id);

  const payment = has(POLICY.payment.stdFact) ? [POLICY.payment.std, ...(has(POLICY.payment.msmeFact) ? [POLICY.payment.msme] : [])] : [];
  const msmeIn = invite.filter((x) => x.sc?.msme);
  const paymentLine = payment.length
    ? line(`Payment: ${POLICY.payment.std} days from invoice${payment.length > 1 ? `; ${POLICY.payment.msme} days for registered MSME suppliers${msmeIn.length ? ` (${list(msmeIn.map((x) => sup(x.id)))} ${msmeIn.length > 1 ? "are" : "is"} one)` : ""}` : ""}.`, [POLICY.payment.stdFact, payment.length > 1 ? POLICY.payment.msmeFact : "", ...msmeIn.map((x) => x.sc!.fact)], { tag: `Used ${POLICY.payment.std}-day payment terms`, pair: "pay" })
    : null;

  // Price adjustment: copy the current contract's clause; otherwise the policy's rule for 12+ month contracts.
  const contract = cat?.contracts.find((c) => has(c.adjust.fact)) ?? null;
  const required = (qty.months ?? 0) >= POLICY.index.minMonths;
  const adjust: RfqPlan["adjust"] = contract
    ? { kind: "contract", required, line: line(`Price: ${contract.adjust.text}, as in the current contract.`, [contract.adjust.fact], { tag: "Price clause from the current contract", pair: "adjust" }) }
    : required && has(POLICY.index.fact)
      ? { kind: "policy", required, line: line(`Price: linked to the ${cat?.index ?? "relevant published index"}, with a cap on each revision. Your documents don't set the cap: agree one before sending.`, [POLICY.index.fact], { tag: "Index-linked price, as policy requires", pair: "adjust" }) }
      : { kind: "fixed", required, line: line("Price: fixed for this order.", [], { pair: "adjust" }) };

  const sustain = [POLICY.cocFact, cat?.sustain.fact].filter((x): x is string => has(x));
  const sustainLine = sustain.length
    ? line(`${has(POLICY.cocFact) ? "Sign the Supplier Code of Conduct and a sustainability declaration" : ""}${cat && has(cat.sustain.fact) ? `${has(POLICY.cocFact) ? "; " : ""}${cat.sustain.text}` : ""}.`, sustain, { tag: "Added sustainability clause", pair: "sustain" })
    : null;
  const evaluation = has(POLICY.evaluation.fact) ? line(`Scoring: ${POLICY.evaluation.text}.`, [POLICY.evaluation.fact], { tag: "Policy scoring weights", pair: "eval" }) : null;

  // Budget: estimate from the latest market price, compare with the plan, and pick the approver.
  const series: Series | undefined = cat ? kb.series[cat.id] : undefined;
  let estimate: RfqPlan["estimate"] = null, approver: RfqPlan["approver"] = null, unplanned: Line | null = null, quotesNeeded: boolean | null = null;
  if (cat && series && has(series.fact) && qty.total != null) {
    const last = series.points.at(-1)!;
    const perUnit = req.unit === "tonnes" && series.unit === "kg" ? 1000 : 1;
    const value = qty.total * perUnit * last.price;
    const annual = qty.months ? (value * 12) / qty.months : value;
    quotesNeeded = value > POLICY.quotes.above;
    const inPlan = has(cat.plan.fact);
    const over = inPlan ? ((annual - cat.plan.budget) / cat.plan.budget) * 100 : null;
    estimate = {
      annual,
      line: line(`Estimated ${money(annual)}${qty.months ? " a year" : ""} (${count(qty.total * perUnit)} × ${rs(last.price)}, the ${monthLabel(last.month)} price)${over != null ? ` against ${money(cat.plan.budget)} planned: ${pct(Math.abs(over))} ${over > 0 ? "over" : "under"} plan` : ""}.`, [series.fact, inPlan ? cat.plan.fact : ""], { tag: "Checked against the annual plan", pair: "budget" }),
    };
    if (has(POLICY.approvalFact)) {
      const band = POLICY.approvals.find((b) => value <= b.upTo)!;
      const tooHigh = over != null && over > POLICY.unplanned.overPct && has(POLICY.unplanned.fact);
      const who = tooHigh ? "the CFO" : band.who;
      const why = [band.upTo === Infinity ? "above Rs 1 crore" : "", tooHigh ? `more than ${POLICY.unplanned.overPct}% over plan` : ""].filter(Boolean);
      approver = { who, line: line(`Needs ${who}'s sign-off${why.length ? `: ${list(why)}` : ""}.`, [POLICY.approvalFact, tooHigh ? POLICY.unplanned.fact : ""], { tag: "Approval route", pair: "budget" }) };
    }
  } else if (!cat && has(POLICY.planScopeFact)) {
    unplanned = line(`${cap(req.item)} ${/s\b|\)$/.test(req.item) ? "are" : "is"} not in the Annual Procurement Plan.`, [POLICY.planScopeFact], { tag: "Flagged as unplanned", pair: "budget" });
    if (has(POLICY.unplanned.fact)) approver = { who: "the CFO", line: line("Unplanned purchases need the CFO's sign-off.", [POLICY.unplanned.fact], { tag: "Approval route", pair: "budget" }) };
  }
  return { cat, qty, spec, safety, invite, exclude, qualified, unverified, payment, paymentLine, adjust, sustain, sustainLine, evaluation, estimate, approver, unplanned, quotesNeeded };
}

function groundedRfq(req: Request, p: RfqPlan): Draft {
  const { cat } = p;
  const rfq = cat?.rfq;
  const describe = (x: Invitee) => x.sc?.passed
    ? `${sup(x.id)} (${rfq?.award.sup === x.id ? "incumbent; " : ""}${x.sc.quality}% quality, ${x.sc.otif}% OTIF)`
    : `${sup(x.id)} (bid ${rs(x.bid!.price)} in ${rfq!.code})`;
  const invitees = p.invite.map(describe);
  const inviteLine = p.invite.length
    ? line(`Invite ${list(invitees)}.`, [...p.invite.map((x) => x.bid?.fact ?? ""), ...p.invite.map((x) => x.sc?.fact ?? "")], { tag: `Suggested ${p.invite.length} supplier${p.invite.length > 1 ? "s" : ""} from past RFQ results`, pair: "suppliers" })
    : line(`I don't know which suppliers to invite: there are no past RFQs or scorecards for ${req.item} in your documents. Add suppliers before sending.`, [], { tone: "gap", pair: "suppliers" });
  const short = p.qualified.length < POLICY.quotes.min && p.quotesNeeded !== false;
  const supplierGap = p.unverified.length
    ? line(`I don't know if ${list(p.unverified.map(sup))} passed recent audits: there are no scorecards for ${p.unverified.length > 1 ? "them" : "it"}. Policy needs ${POLICY.quotes.min} qualified quotes above Rs 5 lakh, so confirm before sending.`, [POLICY.quotes.fact, rfq?.listed ?? ""], { tone: "gap" })
    : p.invite.length && short
      ? line(`Only ${list(p.qualified.map(sup))} ${p.qualified.length > 1 ? "are" : "is"} qualified on record, and policy needs ${POLICY.quotes.min} quotes above Rs 5 lakh. Add a supplier or record an exception.`, [POLICY.quotes.fact, POLICY.qualifiedFact], { tone: "warn" })
      : null;
  return {
    title: `RFQ: ${cat ? cat.label : cap(req.item)}${p.qty.months ? `, ${p.qty.months}-month supply` : ""}`,
    sections: [
      section("Scope", [line(`${cap(p.qty.text)}, ${where(req, false)}.`, [], { pair: "scope" })]),
      section("Specification", [
        p.spec ?? line(`I don't know the spec: there's no past RFQ for ${req.item} in your documents. Add it before sending.`, [], { tone: "gap", pair: "spec" }),
        p.safety ?? line("Goods must be free from defects; samples may be requested before award.", [], { pair: "safety" }),
      ]),
      section("Suppliers to invite", [inviteLine, ...p.exclude.map((x) => x.line), supplierGap]),
      section("Commercial terms", [p.paymentLine ?? line("I don't know your payment terms: no payment policy was found.", [], { tone: "gap", pair: "pay" }), p.adjust.line]),
      section("Sustainability", [p.sustainLine]),
      section("Evaluation", [p.evaluation]),
      section("Budget & approval", [
        p.estimate?.line ?? p.unplanned,
        !p.estimate && line("No past pricing for this item. Add data or set a target manually.", [], { tone: "gap" }),
        p.approver?.line,
      ]),
      section("Submission", [line("Quotes due in 14 days, valid for 90 days.", [], { pair: "due" })]),
    ].filter((s) => s.lines.length),
  };
}

const GENERIC_SPEC: Record<string, string> = {
  boxes: "Corrugated boxes, 3-ply or 5-ply; sizes to be confirmed with suppliers.",
  film: "Packaging film suitable for food; thickness to be confirmed.",
  cold: "Refrigerated trucks suitable for chilled food.",
};

/** What an assistant writes with the request alone. */
function genericRfq(req: Request): Draft {
  const qty = quantity(req, req.cat ? CATEGORIES[req.cat] : null);
  return {
    title: `Request for Quotation: ${cap(req.item)}`,
    sections: [
      section("Scope", [line(`Supply of ${qty.text}, ${req.cat === "cold" ? "" : "delivered to "}${where(req, true)}.`, [], { pair: "scope" })]),
      section("Specification", [
        line(GENERIC_SPEC[req.cat ?? ""] ?? `${cap(req.item)} to standard industry specifications.`, [], { pair: "spec" }),
        line(req.cat === "cold" ? "Keep the required temperature for the whole journey." : "Goods must be food-safe and free from defects; samples may be requested.", [], { pair: "safety" }),
      ]),
      section("Suppliers", [line("Invite 3–5 reputable suppliers in the region.", [], { pair: "suppliers" })]),
      section("Commercial terms", [line("Payment: 30 days from invoice.", [], { pair: "pay" }), line("Prices fixed for the full contract period.", [], { pair: "adjust" })]),
      section("Sustainability", [line(req.cat === "cold" ? "Fuel-efficient vehicles preferred." : "Eco-friendly materials preferred.", [], { pair: "sustain" })]),
      section("Evaluation", [line("Lowest price, quality and delivery capability.", [], { pair: "eval" })]),
      section("Submission", [line("Quotes due in 14 days, valid for 90 days.", [], { pair: "due" })]),
    ],
  };
}

interface RfqClaims { spec: string | null; payment: number[]; invite: string[]; exclude: string[]; sustain: string[]; adjust: "contract" | "policy" | "fixed"; approver: string | null }
const rfqClaims = (p: RfqPlan): RfqClaims => ({
  spec: p.spec ? p.cat!.rfq.spec.text : null, payment: p.payment, invite: p.invite.map((x) => x.id), exclude: p.exclude.map((x) => x.id),
  sustain: p.sustain, adjust: p.adjust.kind, approver: p.approver?.who ?? null,
});
const GENERIC_RFQ: RfqClaims = { spec: null, payment: [30], invite: [], exclude: [], sustain: [], adjust: "fixed", approver: null };

function rfqChecks(truth: RfqPlan, g: RfqClaims, c: RfqClaims): Check[] {
  const cat = truth.cat;
  const qualifiedOnRecord = (ids: string[]) => ids.filter((id) => SCORECARDS[id]?.passed && SCORECARDS[id].status === "Approved");
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
  const unq = truth.exclude.map((x) => x.id);
  const v = (ok: boolean, yes: string, no: string): Verdict => ({ ok, note: ok ? yes : no });
  const both = (label: string, id: string, facts: string[], fn: (x: RfqClaims, isGeneric: boolean) => Verdict): Check => ({ id, label, facts, generic: fn(g, true), grounded: fn(c, false) });
  return [
    { id: "scope", label: "Quantity, site & schedule", facts: [], generic: v(true, "From the request", ""), grounded: v(true, "From the request", "") },
    { id: "quality", label: "Quality & food-safety terms", facts: [], generic: v(true, "Stated", ""), grounded: v(true, "Stated", "") },
    { id: "due", label: "Submission deadline", facts: [], generic: v(true, "Stated", ""), grounded: v(true, "Stated", "") },
    both("Spec matches the last award", "spec", truth.spec?.cites ?? [], (x, gen) => truth.spec ? v(x.spec === cat!.rfq.spec.text, `As in ${cat!.rfq.code}`, gen ? "Generic spec" : "Spec missing") : v(false, "", "No past spec on record")),
    both("Payment terms per policy", "pay", truth.paymentLine?.cites.filter((x) => x.startsWith("pay.")) ?? [], (x) => v(same(x.payment, truth.payment), `${truth.payment.join(" / ")} days`, x.payment.length ? `Says ${x.payment.join(" / ")} days; policy is ${truth.payment.join(" / ")}` : "Not stated")),
    both("3 qualified suppliers invited", "suppliers", [POLICY.quotes.fact, POLICY.qualifiedFact], (x) => {
      const q = qualifiedOnRecord(x.invite);
      return v(q.length >= POLICY.quotes.min, `${q.length} qualified`, x.invite.length ? `Only ${list(q.map(sup)) || "none"} qualified on record` : "Names no suppliers");
    }),
    both("Unqualified suppliers left out", "excluded", truth.exclude.flatMap((x) => x.line.cites), (x) => unq.length
      ? v(unq.every((id) => x.exclude.includes(id)) && !x.invite.some((id) => unq.includes(id)), `${list(unq.map(sup))} left out`, `Doesn't know ${list(unq.map(sup))} ${unq.length > 1 ? "are" : "is"} barred`)
      : v(qualifiedOnRecord(x.invite).length > 0, "Audit status checked", "No supplier checked")),
    both("Sustainability clause", "sustain", truth.sustain, (x) => v(truth.sustain.length > 0 && truth.sustain.every((id) => x.sustain.includes(id)), "Your policy's terms", "Generic wording")),
    both("Price adjustment clause", "adjust", truth.adjust.line.cites, (x) => truth.adjust.required
      ? v(x.adjust === truth.adjust.kind, truth.adjust.kind === "contract" ? "Matches the contract" : "Index-linked, per policy", x.adjust === "fixed" ? "Fixed price for 12 months" : "Not per policy")
      : v(true, "Fixed price is fine here", "")),
    both("Budget & approval route", "budget", [...(truth.estimate?.line.cites ?? truth.unplanned?.cites ?? []), ...(truth.approver?.line.cites ?? [])], (x) => v(!!truth.approver && x.approver === truth.approver.who, `Needs ${truth.approver?.who.replace(/^the /, "")}`, x.approver ? "Wrong approver" : "No budget check")),
  ];
}

// ------------------------------------------------------------------ negotiation: what the knowledge says
interface NegPlan {
  supId: string | null;
  sc: Supplier | null;
  cat: Category | null;
  contract: Contract | null;
  current: { price: number; line: Line } | null;
  overbilled: Line | null;
  market: { series: Series; last: number; month: string; avg3: number; change: number; peak: { price: number; month: string } } | null;
  target: { line: Line; fromHistory: boolean } | null;
  walk: { line: Line; alt: string | null } | null;
  sla: Line[];
  movement: Line | null;
  volume: Line | null;
  concessions: Line | null;
  risks: Line[];
  talking: Line[];
  payment: { days: number; line: Line | null };
  gaps: Line[];
}

function planNeg(req: Request, kb: KB, known: Set<string>): NegPlan {
  const has = (id?: string) => !!id && known.has(id);
  const supId = req.supplier;
  const sc = supId && SCORECARDS[supId] && has(SCORECARDS[supId].fact) ? SCORECARDS[supId] : null;
  const cat = req.cat ? CATEGORIES[req.cat] : null;
  const contract = cat?.contracts.find((c) => c.sup === supId && has(c.priceFact)) ?? null;
  const award = cat && cat.rfq.award.sup === supId && has(cat.rfq.award.fact) ? cat.rfq.award : null;
  const invoices: Invoice[] = kb.invoices.filter((i) => i.sup === supId && i.cat === cat?.id && has(i.fact)).sort((a, b) => a.date.localeCompare(b.date));
  const unit = cat?.unit ?? "unit";
  const gaps: Line[] = [];

  // Where we stand: today's price (an amendment beats the signed price), the end date and notice.
  let price: { price: number; cites: string[] } | null = null;
  if (contract) price = contract.amended && has(contract.amended.fact) ? { price: contract.amended.price, cites: [contract.amended.fact] } : { price: contract.price, cites: [contract.priceFact] };
  else if (award) price = { price: award.price, cites: [award.fact] };
  const lastInv = invoices.at(-1);
  if (price && lastInv && lastInv.contractPrice === price.price) price.cites.push(lastInv.fact);
  else if (!price && lastInv) price = { price: lastInv.contractPrice, cites: [lastInv.fact] };
  const end = contract && has(contract.termFact) ? { date: contract.end, notice: contract.notice, cites: [contract.termFact] } : award ? { date: endOf(award.from, award.months), notice: undefined, cites: [award.fact] } : null;
  const current = price
    ? { price: price.price, line: line(`Current price ${rs(price.price)}/${unit}${end ? `; the ${contract ? "contract" : "rate contract"} ends ${end.date}` : ""}.${end?.notice ? ` Notice not to renew is due by ${end.notice.by}.` : ""}`, [...price.cites, ...(end?.cites ?? [])], { tag: "Current terms from your records", pair: "current" }) }
    : null;
  if (!current) gaps.push(line(`I don't know the current price: there's no contract, award or invoice for ${supId ? sup(supId) : "this supplier"} and ${req.item}.`, [], { tone: "gap", pair: "current" }));
  const over = invoices.filter((i) => i.price > i.contractPrice);
  const overbilled = over.length
    ? line(`Invoice ${list(over.map((i) => i.no))} charged ${rs(over[0].price)}/${unit} against the contract's ${rs(over[0].contractPrice)}: recover ${money(over.reduce((s, i) => s + (i.price - i.contractPrice) * i.qty, 0))} first.`, [...over.map((i) => i.fact), contract?.priceFact ?? ""], { tag: "Found an overbilled invoice" })
    : null;

  // Target and walk-away, from the price history and the other bidders.
  const series = cat ? kb.series[cat.id] : undefined;
  const pts = series && has(series.fact) ? series.points : null;
  const market = pts ? {
    series: series!, last: pts.at(-1)!.price, month: pts.at(-1)!.month,
    avg3: pts.slice(-3).reduce((s, p) => s + p.price, 0) / 3,
    change: ((pts.at(-1)!.price - pts[0].price) / pts[0].price) * 100,
    peak: pts.reduce((a, p) => (p.price > a.price ? p : a)),
  } : null;
  let target: NegPlan["target"] = null, walk: NegPlan["walk"] = null;
  if (market && current) {
    const hold = current.price <= market.last;
    target = hold
      ? { fromHistory: true, line: line(`Target: hold at ${rs(current.price)}/${unit}. The market is ${rs(market.last)} (${monthLabel(market.month)}) and ${market.change >= 0 ? "up" : "down"} ${pct(Math.abs(market.change))} in 12 months, so you're already ${pct(((market.last - current.price) / market.last) * 100)} below it.`, [market.series.fact, ...price!.cites], { tag: "Target from 12-month price history", pair: "target" }) }
      : { fromHistory: true, line: line(`Target ${rs(market.last)}/${unit}: the ${monthLabel(market.month)} market price (3-month average Rs ${market.avg3.toFixed(1)}).`, [market.series.fact], { tag: "Target from 12-month price history", pair: "target" }) };
    const ceiling = Math.max(current.price, market.last);
    // An alternative backs the walk-away only if it bid at or under it.
    const others = cat!.rfq.bids.filter((b) => b.sup !== supId && !b.disqualified && has(b.fact) && SCORECARDS[b.sup]?.passed !== false).sort((a, b) => a.price - b.price);
    const alt = others.find((b) => b.price <= ceiling) ?? null;
    const dearer = alt ? null : others[0] ?? null;
    const barred = cat!.rfq.bids.filter((b) => b.sup !== supId && (b.disqualified || SCORECARDS[b.sup]?.passed === false) && has(b.fact));
    walk = {
      alt: alt?.sup ?? null,
      line: line(`Walk away above ${rs(ceiling)}/${unit} (${ceiling === current.price ? "today's price" : "the market price"})${alt ? `: ${sup(alt.sup)} bid ${rs(alt.price)} in ${cat!.rfq.code}${alt.note ? `, ${alt.note}` : ""}` : " and re-tender"}.${dearer ? ` ${sup(dearer.sup)} bid more (${rs(dearer.price)}).` : ""}${barred.length ? ` ${list(barred.map((b) => sup(b.sup)))} ${barred.length > 1 ? "are" : "is"} not an option.` : ""}`,
        [market.series.fact, ...(alt ? [alt.fact] : dearer ? [dearer.fact] : []), ...barred.map((b) => SCORECARDS[b.sup]?.passed === false ? SCORECARDS[b.sup].fact : b.fact)], { tag: alt ? `Walk-away backed by ${sup(alt.sup)}'s bid` : "Walk-away from the market price", pair: "walk" }),
    };
  } else {
    gaps.push(line("No past pricing for this item. Add data or set a target manually.", [], { tone: "gap", pair: "target" }));
  }

  // Leverage: service levels, the market's direction, the year's volume.
  const sla: Line[] = [];
  if (sc) {
    const slaTarget = contract && has(contract.sla.fact) ? { pct: contract.sla.otif, fact: contract.sla.fact } : cat?.foodContact && has(POLICY.otifTarget.fact) ? { pct: POLICY.otifTarget.pct, fact: POLICY.otifTarget.fact } : null;
    const months = sc.otifMonths && has(sc.otifMonths.fact) ? sc.otifMonths : null;
    const under = months ? months.values.filter((x) => x < (contract?.penalty.move?.below ?? 0)).length : 0;
    if (months && slaTarget) {
      const move = contract?.penalty.move && under >= 2 && has(contract.penalty.fact) ? ` Two months under ${contract.penalty.move.below}% lets you move up to ${contract.penalty.move.share}% of volume.` : "";
      sla.push(line(`OTIF ${list(months.values.map((x) => `${x}%`))} (${months.label}) against a ${slaTarget.pct}% SLA.${move}`, [months.fact, slaTarget.fact, move ? contract!.penalty.fact : ""], { tag: "SLA breach as leverage", pair: "sla" }));
    } else if (slaTarget) {
      sla.push(line(`On time ${sc.otif}% against a ${slaTarget.pct}% target; ${sc.quality}% of lots accepted.${sc.otif >= slaTarget.pct ? " A strong performer: trade a price hold for continuity." : ""}`, [sc.fact, slaTarget.fact], { tag: "Performance from the scorecard", pair: "sla" }));
    } else {
      sla.push(line(`On time ${sc.otif}%; ${sc.quality}% of loads accepted.`, [sc.fact], { tag: "Performance from the scorecard", pair: "sla" }));
    }
    const rejected = 100 - sc.quality;
    if (contract?.sla.rejects != null && rejected > contract.sla.rejects && has(contract.sla.fact)) sla.push(line(`${pct(rejected)} of lots rejected against a ${contract.sla.rejects}% limit.`, [sc.fact, contract.sla.fact]));
  }
  const movement = market
    ? market.peak.price > market.last
      ? line(`${cap(cat!.item)} prices are down ${pct(((market.peak.price - market.last) / market.peak.price) * 100)} from the ${monthLabel(market.peak.month)} peak of ${rs(market.peak.price)}.`, [market.series.fact])
      : null
    : null;
  const volume = cat && has(cat.plan.fact) ? line(`FY27 plan: ${count(cat.plan.volume)} ${cat.units}. Offer volume visibility, not shorter payment terms.`, [cat.plan.fact, has(POLICY.payment.noShortFact) ? POLICY.payment.noShortFact : ""]) : null;

  const con = cat?.rfq.concessions;
  const concessions = con && con.sup === supId && has(con.fact)
    ? line(`Keep ${con.text}.`, [con.fact, contract?.buffer && has(contract.buffer.fact) ? contract.buffer.fact : "", contract && has(contract.payment.fact) ? contract.payment.fact : ""], { tag: "Past concessions to keep", pair: "concessions" })
    : null;
  if (!concessions && supId) gaps.push(line(`I don't know of past concessions from ${sup(supId)}: none are recorded in your documents.`, [], { tone: "gap", pair: "concessions" }));

  const risks: Line[] = [];
  if (award?.share && cat) {
    const other = cat.rfq.bids.find((b) => b.sup !== supId && b.note && has(b.fact));
    risks.push(line(`${sup(supId!)} carries ${award.share}% of the volume${other ? `, and ${sup(other.sup)} can supply only ${other.note!.replace(/^up to /, "")}` : ""}.`, [award.fact, other?.fact ?? ""]));
  }
  if (sc && /observation/.test(sc.audit)) risks.push(line(`Its last audit ${sc.audit}: ask for them to be closed.`, [sc.fact]));
  if (cat) for (const s of Object.values(SCORECARDS)) if (s.cat === cat.id && s.id !== supId && !s.passed && has(s.fact)) risks.push(line(`${sup(s.id)}, another supplier of ${cat.item}, is suspended after a failed audit: few alternatives.`, [s.fact]));
  if (cat?.service && sc?.note && has(sc.note.fact)) risks.push(line(`${sup(sc.id)} had ${sc.note.text}: hold it to the temperature terms.`, [sc.note.fact, has(cat.service.fact) ? cat.service.fact : ""]));

  const days = sc?.msme ? POLICY.payment.msme : POLICY.payment.std;
  const dayFact = sc?.msme ? POLICY.payment.msmeFact : POLICY.payment.stdFact;
  const payLine = has(dayFact) ? line(`"Payment stays at ${days} days${contract?.payment.early ? ", with the 1% early-payment option" : ""}."`, [dayFact, sc?.msme ? sc.fact : "", contract?.payment.early && has(contract.payment.fact) ? contract.payment.fact : ""], { tag: "Kept payment terms per policy", pair: "pay" }) : null;

  const talking: Line[] = [];
  if (sla[0]?.tag === "SLA breach as leverage") talking.push(line(`"Three months under ${contract?.penalty.move?.below ?? 90}% OTIF: what's your fix before we talk price?"`, sla[0].cites.slice(0, 1)));
  if (target && market && current) talking.push(current.price <= market.last
    ? line(`"Prices are up ${pct(market.change)}, but we want ${rs(current.price)} held for the next 12 months."`, [market.series.fact])
    : line(`"The market is ${rs(market.last)}/${unit}; we expect to renew at or below that."`, [market.series.fact]));
  if (cat && has(cat.plan.fact)) talking.push(line(`"We can commit ${count(cat.plan.volume)} ${cat.units} for FY27 in return for a 6-month price hold."`, [cat.plan.fact]));
  if (payLine) talking.push(payLine);

  // What would make a price claim checkable is an index series, and there isn't one among the documents.
  if (contract && has(contract.adjust.fact)) gaps.push(line(`I don't know if ${contract.adjust.index.replace(/ index$/, "")} costs justify any increase: the ${contract.adjust.index} isn't in your documents. Add it to check a claim under the price clause.`, [contract.adjust.fact], { tone: "gap", pair: "index" }));
  else if (supId) gaps.push(line(`I don't know ${sup(supId)}'s price-adjustment or penalty terms: there's no contract with ${sup(supId)} for ${req.item} in your documents.`, [], { tone: "gap", pair: "index" }));

  return { supId, sc, cat, contract, current, overbilled, market, target, walk, sla, movement, volume, concessions, risks, talking, payment: { days, line: payLine }, gaps };
}

function groundedNeg(req: Request, p: NegPlan): Draft {
  const who = p.supId ? sup(p.supId) : "Supplier";
  return {
    title: `Negotiation brief: ${who}, ${req.item}`,
    sections: [
      section("Where you stand", [p.current?.line, p.overbilled]),
      section("Target & walk-away", [p.target?.line, p.walk?.line]),
      section("Leverage", [...p.sla, p.movement, p.volume]),
      section("Past concessions", [p.concessions]),
      section("Risks", p.risks),
      section("Talking points", p.talking),
      section("I don't know", p.gaps),
    ].filter((s) => s.lines.length),
  };
}

function genericNeg(req: Request): Draft {
  return {
    title: `Negotiation prep: ${req.supplier ? sup(req.supplier) : "supplier"} renewal, ${req.item}`,
    sections: [
      section("Objectives", [
        line("Target: a 5–10% price reduction on the current contract.", [], { pair: "target" }),
        line("Walk-away: know your BATNA, such as switching to another supplier.", [], { pair: "walk" }),
      ]),
      section("Leverage", [line("Your purchase volume and the length of the relationship.", [], { pair: "sla" }), line("Competing quotes from other suppliers in the market.")]),
      section("Past concessions", [line("Review earlier agreements for discounts or concessions.", [], { pair: "concessions" })]),
      section("Risks", [line("Supply disruption, quality issues and raw-material price swings.")]),
      section("Talking points", [
        line(`"We value a long-term partnership."`),
        line(`"Can you offer a volume-based discount?"`),
        line(`"We can pay in 30 days in return for a lower price."`, [], { pair: "pay" }),
      ]),
    ],
  };
}

interface NegClaims { target: boolean; walk: boolean; talking: boolean; current: boolean; history: boolean; alt: string | null; sla: boolean; index: boolean; concessions: boolean; payment: { days: number[]; forPrice: boolean } }
const negClaims = (p: NegPlan): NegClaims => ({
  target: !!p.target, walk: !!p.walk, talking: p.talking.length > 0, current: !!p.current, history: !!p.target?.fromHistory, alt: p.walk?.alt ?? null,
  sla: p.sla.length > 0, index: false, concessions: !!p.concessions, payment: { days: p.payment.line ? [p.payment.days] : [], forPrice: false },
});
const GENERIC_NEG: NegClaims = { target: true, walk: true, talking: true, current: false, history: false, alt: null, sla: false, index: false, concessions: false, payment: { days: [30], forPrice: true } };

function negChecks(truth: NegPlan, g: NegClaims, c: NegClaims): Check[] {
  const v = (ok: boolean, yes: string, no: string): Verdict => ({ ok, note: ok ? yes : no });
  const both = (label: string, id: string, facts: string[], fn: (x: NegClaims, isGeneric: boolean) => Verdict): Check => ({ id, label, facts, generic: fn(g, true), grounded: fn(c, false) });
  return [
    both("Target price", "target", [], (x) => v(x.target, "Stated", "None set")),
    both("Walk-away point", "walk", [], (x) => v(x.walk, "Stated", "None set")),
    both("Talking points", "talking", [], (x) => v(x.talking, "Ready to use", "None")),
    both("Current price & end date", "current", truth.current?.line.cites ?? [], (x) => v(x.current, "From your records", truth.current ? "Doesn't know the contract" : "Not on record")),
    both("Target from price history", "history", truth.market ? [truth.market.series.fact] : [], (x, gen) => v(x.history, "From 12 months of prices", gen ? "A guess: 5–10%" : "No price history")),
    both("Walk-away backed by an alternative", "alt", truth.walk?.line.cites ?? [], (x, gen) => v(!!x.alt, `${sup(x.alt ?? "")}'s past bid`, gen ? "No alternative named" : "No cheaper bid on record")),
    both("Supplier performance as leverage", "sla", truth.sla.flatMap((l) => l.cites), (x) => v(x.sla, "From the scorecard", "Not used")),
    both("Price claim checked against the index", "index", truth.contract ? [truth.contract.adjust.fact] : [], (x, gen) => v(x.index, "Checked", gen ? "Not checked" : "No index data: said so")),
    both("Past concessions kept", "concessions", truth.concessions?.cites ?? [], (x, gen) => v(x.concessions, "Listed", truth.concessions ? (gen ? "Doesn't know them" : "Missing") : "None on record")),
    both("Payment terms within policy", "pay", truth.payment.line?.cites ?? [], (x) => v(!x.payment.forPrice && x.payment.days.length > 0 && x.payment.days.every((d) => d === truth.payment.days), `${truth.payment.days} days kept`, x.payment.forPrice ? `Offers ${x.payment.days[0]} days for price` : "Not stated")),
  ];
}

// ------------------------------------------------------------------ both panes for one request
export const citesOf = (d: Draft) => uniq(d.sections.flatMap((s) => s.lines.flatMap((l) => l.cites)));

export function compose(flow: Flow, text: string, kb: KB): Outcome {
  const request = parseRequest(text);
  const { lit, known } = recall(kb, text);
  const all = new Set(kb.facts.map((x) => x.id));
  let generic: Draft, grounded: Draft, checks: Check[];
  if (flow === "rfq") {
    const plan = planRfq(request, kb, known);
    generic = genericRfq(request);
    grounded = groundedRfq(request, plan);
    checks = rfqChecks(planRfq(request, kb, all), GENERIC_RFQ, rfqClaims(plan));
  } else {
    const plan = planNeg(request, kb, known);
    generic = genericNeg(request);
    grounded = groundedNeg(request, plan);
    checks = negChecks(planNeg(request, kb, all), GENERIC_NEG, negClaims(plan));
  }
  const used = citesOf(grounded);
  return {
    flow, request, generic, grounded, checks,
    score: { generic: checks.filter((c) => c.generic.ok).length, grounded: checks.filter((c) => c.grounded.ok).length },
    used, docs: uniq(used.map((id) => kb.byId.get(id)!.doc)), lit: lit.length,
  };
}
