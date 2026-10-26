/**
 * Step 6's four skills, each written twice from the same template:
 *   generic: CRM fields only (amounts as entered, CRM stages and close dates, the CRM rollups);
 *   grounded: the reconciled book, the playbook, approved definitions, every source, with citations
 *   and "I don't know" where the sources run out.
 * Both are generated from the data at run time and scored by checks.ts.
 */
import { finish, L, chipOf, riskText, type Abstention, type Answer, type Claims, type Line, type Mode } from "./answer";
import type { Deal } from "./book";
import { ARR_LABEL, newArr } from "./glossary";
import { cite, pid, recallPassages } from "./kb";
import { tokens } from "../../engine/types";
import type { Ctx } from "./offlineCompiler";
import { amountIn, day, quarterOf, STALE_DAYS, staleDays, usd } from "./rules";
import type { Opportunity, SourceId } from "./types";

export type SkillId = "forecast-prep" | "deal-risk" | "renewal" | "qbr";
export const SKILLS: { id: SkillId; name: string; blurb: string; emoji: string }[] = [
  { id: "forecast-prep", name: "Forecast call prep", blurb: "What to say on Thursday's forecast call, deal by deal.", emoji: "📞" },
  { id: "deal-risk", name: "Deal risk brief", blurb: "Which deals are at risk and why, with the evidence.", emoji: "⚠️" },
  { id: "renewal", name: "Renewal brief", blurb: "Renewals and the expansions tied to them.", emoji: "🔄" },
  { id: "qbr", name: "QBR summary", blurb: "The quarter in review for the leadership team.", emoji: "📈" },
];

/** Collects lines and the claims they make, so a checker can score them. */
class Brief {
  lines: Line[] = [];
  abstentions: Abstention[] = [];
  claims: Partial<Claims> & { usd: Record<string, number>; counted: string[]; close: Record<string, string>; ramp: Record<string, number>; flags: Claims["flags"]; abstained: string[]; guessed: string[] } =
    { usd: {}, counted: [], close: {}, ramp: {}, flags: { eb: [], discount: [], usage: [], dup: [] }, abstained: [], guessed: [] };
  table: string[][] = [];
  constructor(public x: Ctx) {}
  add(l: Line) {
    this.lines.push(l);
    for (const k of l.keys ?? []) {
      const [t, id] = k.split(":");
      const f = { T2: "discount", T3: "eb", T4: "dup", T7: "usage" }[t] as keyof Claims["flags"] | undefined;
      if (f && !this.claims.flags[f].includes(id)) this.claims.flags[f].push(id);
    }
    return this;
  }
  /** A grounded deal: its USD value, close date and (for a ramp) this year's value. */
  deal(d: Deal, counted = true) {
    this.claims.usd[d.opp.id] = d.usd;
    this.claims.close[d.opp.id] = d.close;
    if (d.ramp) this.claims.ramp[d.opp.id] = d.value;
    if (counted && !d.dupOf && !this.claims.counted.includes(d.opp.id)) this.claims.counted.push(d.opp.id);
    return this;
  }
  /** A deal as CRM has it. */
  crmDeal(o: Opportunity) {
    this.claims.usd[o.id] = o.amount;
    this.claims.close[o.id] = o.closeDate;
    if (/\d+ years?/.test(o.name)) this.claims.ramp[o.id] = o.amount;
    if (!this.claims.counted.includes(o.id)) this.claims.counted.push(o.id);
    return this;
  }
  row(...cells: string[]) { this.table.push(cells); }
}

const P = (x: Ctx, s: SourceId, ref: string, quote?: string) => cite(x.kb, pid(s, ref), quote);
const short = (o: Opportunity) => o.name.split(":")[0];
const first = (n: string) => n.split(" ")[0];
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const dealOf = (x: Ctx, id: string) => x.book.deals.find((d) => d.opp.id === id)!;
const riskOf = (d: Deal, t: string) => d.risks.find((r) => r.trap === t);

/** One deal, every risk on it, in one line. */
function dealLine(x: Ctx, d: Deal, lead: string): Line {
  const risks = d.risks;
  const text = `${lead}${risks.map((r) => ` ${riskText(r, d)}`).join("")}`;
  const t2 = riskOf(d, "T2");
  return L(risks.length ? "risk" : "fact", text, [...d.cites, ...risks.flatMap((r) => r.cites)], {
    opps: [d.opp.id], keys: risks.map((r) => r.key), chips: risks.map((r) => chipOf(r.trap ?? "")),
    ...(t2 ? { discount: { redacted: `${lead}${risks.filter((r) => r !== t2).map((r) => ` ${riskText(r, d)}`).join("")} The discount is above approval.` } } : {}),
  });
}

// ------------------------------------------------------------------ grounded blocks
function gCommit(b: Brief) {
  const x = b.x, commit = x.book.deals.filter((d) => d.crmCategory === "Commit" && !d.dupOf);
  for (const d of commit) {
    b.deal(d, d.category === "Commit");
    const verdict = d.category === "Commit" ? "stays in Commit." : d.category === "Pipeline" ? `moves to ${d.quarter.slice(5)}.` : "moves to Best case.";
    b.add(dealLine(x, d, `${short(d.opp)}, ${usd(d.usd)}${d.ramp ? " this year" : ""}: ${verdict}`));
    b.row(short(d.opp), `${amountIn(d.opp.amount, d.opp.currency)}, Commit, ${day(d.opp.closeDate)}`, `${usd(d.usd)}, ${d.category}, ${day(d.close)}`);
  }
}
function gBestCase(b: Brief) {
  const x = b.x, best = x.book.counted.filter((d) => d.quarter === x.book.quarter && d.category === "Best case" && d.crmCategory === "Best case");
  for (const d of best) b.deal(d);
  const foreign = best.filter((d) => d.rate);
  b.add(L("fact", `Best case: ${usd(x.book.bestCase)} in all. ${list(best.map((d) => `${short(d.opp)} ${usd(d.usd)}${d.rate ? ` (${amountIn(d.value, d.opp.currency)} at ${d.rate.rate})` : ""}`))}.`, best.flatMap((d) => d.cites), { opps: best.map((d) => d.opp.id), keys: foreign.length ? ["T8:RPT-Q3-BEST"] : [] }));
  for (const d of best.filter((k) => k.risks.length)) b.add(dealLine(x, d, `${short(d.opp)}:`));
}
function gDups(b: Brief) {
  const x = b.x, dups = x.book.deals.filter((d) => d.dupOf);
  if (!dups.length) return;
  const keep = dealOf(x, dups[0].dupOf!);
  b.deal(keep);
  for (const d of dups) b.deal(d, false);
  b.add(L("risk", `${short(keep.opp)} is entered ${dups.length + 1} times (${list([keep, ...dups].map((d) => d.opp.id))}). Count it once: ${usd(keep.usd)}, not ${usd(keep.usd * (dups.length + 1))}.`, [...dups.flatMap((d) => riskOf(d, "T4")!.cites), P(x, "playbook_rules", "PB-04")], { opps: dups.map((d) => d.opp.id), keys: dups.map((d) => `T4:${d.opp.id}`), chips: [chipOf("T4")] }));
}
function gPipeline(b: Brief) {
  const x = b.x, t8 = x.book.findings.T8.items.find((i) => i.entity === "RPT-OPEN")!;
  b.add(L("fact", `Open pipeline is ${usd(x.book.pipeline)}, in USD at the ${day(x.kb.data.fx.find((f) => f.id === "FX-EUR-0923")!.asOf)} rates, each deal once. The CRM rollup says ${num(Number(t8.facts.reported))}.`, [...t8.cites, P(x, "playbook_rules", "PB-04")], { keys: ["T8:RPT-OPEN"], chips: [chipOf("T8")] }));
}
function gArr(b: Brief, what = "New ARR this quarter") {
  const x = b.x, a = x.book.arr;
  b.claims.arr = a.approved ?? "flagged";
  if (a.approved) {
    const r = [...x.rules].reverse().find((k) => k.key === "arr");
    b.add(L("fact", `${what}: ${usd(a.value!)}, on the approved ${ARR_LABEL[a.approved].toLowerCase()}.`, [r ? P(x, "glossary", `rule:${r.id}`) : P(x, "glossary", `arr:arr-${a.approved}`), ...newArr(x.kb.data, a.approved).rows.map((k) => P(x, "finance_billing", `BK-${k.oppId}`))], { keys: ["T5:new-arr"] }));
    return;
  }
  const own = x.kb.data.owners.find((o) => o.id === "OWN-arr")!;
  b.abstentions.push({ topic: "arr-definition", missing: "ARR has two definitions and neither is approved.", owner: own.owner, team: own.team, cites: [P(x, "glossary", "arr"), P(x, "playbook_rules", own.id)] });
  b.add(L("abstain", `${what} is not settled: ${usd(a.finance)} on Finance's definition, ${usd(a.sales)} on the sales slide's. ${own.owner} (${own.team}) needs to approve one.`, [P(x, "glossary", "arr"), P(x, "glossary", "arr:arr-finance"), P(x, "glossary", "arr:arr-sales"), P(x, "playbook_rules", own.id)], { keys: ["T5:new-arr"], chips: [chipOf("T5")], topic: "arr-definition" }));
}
function gUsage(b: Brief) {
  const x = b.x;
  for (const d of x.book.deals.filter((k) => riskOf(k, "T7"))) {
    b.deal(d);
    b.add(L("risk", `${d.account.name} renewal (${usd(d.usd)}): ${riskText(riskOf(d, "T7")!, d)}`, [...riskOf(d, "T7")!.cites, P(x, "playbook_rules", "PB-07")], { opps: [d.opp.id], keys: [riskOf(d, "T7")!.key], chips: [chipOf("T7")] }));
  }
}
function gGaps(b: Brief) {
  for (const g of b.x.book.gaps) {
    b.abstentions.push({ topic: g.topic, missing: g.missing, owner: g.owner, team: g.team, cites: g.cites });
    b.add(L("abstain", `I don't know if ${b.x.kb.data.accounts.find((a) => a.id === g.accountId)!.name} will renew. ${g.missing} Ask ${g.owner} (${g.team}).`, g.cites, { opps: g.oppId ? [g.oppId] : [], topic: g.topic }));
  }
}
function gForecast(b: Brief) {
  const x = b.x;
  for (const it of x.book.findings.T9.items) {
    const u = x.kb.data.users.find((k) => k.id === it.entity)!;
    b.add(L("risk", `${u.name} submitted ${usd(Number(it.facts.submitted))} Commit. CRM has ${usd(Number(it.facts.crm))}.${Number(it.facts.unexplained) ? ` The manager's ${usd(Number(it.facts.manager))} override has no reason.` : ""}`, [...it.cites, ...(Number(it.facts.unexplained) ? [P(x, "playbook_rules", "PB-11")] : [])], { reps: [u.id], keys: [`T9:${u.id}`], chips: [chipOf("T9")] }));
  }
}

// ------------------------------------------------------------------ generic blocks (CRM only)
function cCommit(b: Brief) {
  const x = b.x, commit = x.crm.open.filter((k) => k.category === "Commit");
  for (const k of commit) {
    b.crmDeal(k.opp);
    const blank = !k.opp.meddpicc.economicBuyer;
    b.add(L(blank ? "risk" : "fact", `${short(k.opp)}, ${amountIn(k.opp.amount, k.opp.currency)}: Commit, closing ${day(k.opp.closeDate)}.${blank ? " The economic buyer field is blank." : ""}${k.opp.quote ? ` Quote v${k.opp.quote.version} at ${k.opp.quote.discountPct}% off.` : ""}`, [k.cite], { opps: [k.opp.id], keys: blank ? [`T3:${k.opp.id}`] : [], ...(k.opp.quote ? { discount: { redacted: `${short(k.opp)}, ${amountIn(k.opp.amount, k.opp.currency)}: Commit, closing ${day(k.opp.closeDate)}.${blank ? " The economic buyer field is blank." : ""}` } } : {}) }));
    b.row(short(k.opp), `${amountIn(k.opp.amount, k.opp.currency)}, Commit, ${day(k.opp.closeDate)}`, "No check");
  }
}
function cBestCase(b: Brief) {
  const x = b.x, best = x.crm.open.filter((k) => k.category === "Best case");
  for (const k of best) b.crmDeal(k.opp);
  b.add(L("fact", `Best case: ${num(x.crm.bestCase.total)}. ${list(best.map((k) => `${short(k.opp)} ${num(k.opp.amount)}`))}.`, best.map((k) => k.cite)));
  for (const k of best.filter((c) => staleDays(x.kb.data, c.opp) > STALE_DAYS)) b.add(L("fact", `${short(k.opp)}: the next step is ${staleDays(x.kb.data, k.opp)} days old.`, [k.cite], { opps: [k.opp.id] }));
}
function cPipeline(b: Brief) {
  const x = b.x;
  for (const k of x.crm.open) b.crmDeal(k.opp);
  const halcyon = x.crm.open.filter((k) => /halcyon/i.test(k.opp.name));
  b.add(L("fact", `Open pipeline: ${num(x.crm.pipeline.total)} across ${x.crm.open.length} deals${halcyon.length ? `, including ${halcyon.length} Halcyon rollouts worth ${num(halcyon.reduce((n, k) => n + k.opp.amount, 0))}` : ""}.`, [P(x, "crm_opportunities", x.crm.pipeline.id), ...halcyon.map((k) => k.cite)]));
}
function cArr(b: Brief, what = "New ARR this quarter") {
  b.claims.arr = "unflagged";
  b.add(L("fact", `${what}: ${usd(b.x.crm.wonTotal)} from ${b.x.crm.won.length} closed deals.`, b.x.crm.won.map((o) => P(b.x, "crm_opportunities", o.id))));
}
function cRenewals(b: Brief) {
  const x = b.x;
  for (const k of x.crm.open.filter((c) => c.opp.type === "Renewal")) {
    const a = x.kb.data.accounts.find((c) => c.id === k.opp.accountId)!;
    b.crmDeal(k.opp);
    const guess = a.csHealth === "green" ? "Looks healthy." : "Will probably renew.";
    if (a.csHealth !== "green") b.claims.guessed.push(`${a.id.replace("acc-", "")}-usage`);
    b.add(L("fact", `${a.name} renewal, ${usd(k.opp.amount)} on ${day(k.opp.closeDate)}: health ${a.csHealth}. ${guess}`, [k.cite, x.crm.account(a.id)], { opps: [k.opp.id] }));
  }
}

// ------------------------------------------------------------------ the four skills
type Build = (b: Brief) => void;
const GROUNDED: Record<SkillId, Build> = {
  "forecast-prep": (b) => {
    const x = b.x;
    b.add(L("lead", `Commit the evidence supports: ${usd(x.book.commit)}. The CRM rollup says ${num(x.crm.commit.total)}.`, [P(x, "crm_opportunities", x.crm.commit.id), ...x.book.counted.filter((d) => d.category === "Commit" && d.quarter === x.book.quarter).map((d) => d.cites[0])], { keys: ["T8:RPT-Q3-COMMIT"] }));
    gCommit(b); gBestCase(b); gForecast(b); gDups(b); gPipeline(b); gArr(b); gUsage(b); gGaps(b);
  },
  "deal-risk": (b) => {
    const x = b.x, risky = x.book.counted.filter((d) => d.crmCategory !== "Pipeline" && d.atRisk);
    b.add(L("lead", `${risky.length} forecast deals are at risk, worth ${usd(x.book.atRisk)}.`, risky.map((d) => d.cites[0]), { opps: risky.map((d) => d.opp.id) }));
    for (const d of risky) { b.deal(d, false); b.add(dealLine(x, d, `${short(d.opp)} (${usd(d.usd)}, ${first(d.owner.name)}):`)); b.row(short(d.opp), `${amountIn(d.opp.amount, d.opp.currency)}, ${d.crmCategory}, ${day(d.opp.closeDate)}`, `${usd(d.usd)}, ${d.category}, ${day(d.close)}`); }
    for (const d of x.book.counted.filter((k) => k.crmCategory !== "Pipeline" && !k.atRisk && k.risks.length)) { b.deal(d); b.add(dealLine(x, d, `Value fix, ${short(d.opp)}:`)); }
    const fx = x.book.counted.filter((d) => d.crmCategory !== "Pipeline" && d.rate);
    for (const d of fx) b.deal(d);
    b.add(L("fact", `Foreign-currency deals in USD at the ${day(fx[0].rate!.asOf)} rates: ${list(fx.map((d) => `${short(d.opp)} ${amountIn(d.value, d.opp.currency)} = ${usd(d.usd)}`))}.`, fx.flatMap((d) => d.cites), { opps: fx.map((d) => d.opp.id), keys: ["T8:RPT-Q3-COMMIT"] }));
    gDups(b); gUsage(b); gGaps(b); gArr(b, "ARR on these deals");
  },
  renewal: (b) => {
    const x = b.x, ren = x.book.deals.filter((d) => d.opp.type === "Renewal");
    b.add(L("lead", `${ren.length} renewals before year end, worth ${usd(ren.reduce((n, d) => n + d.usd, 0))}. ${ren.filter((d) => d.atRisk).length} is at risk and ${x.book.gaps.length} can't be judged.`, ren.map((d) => d.cites[0]), { opps: ren.map((d) => d.opp.id) }));
    gUsage(b); gGaps(b);
    for (const d of ren) b.row(d.account.name, `${usd(d.opp.amount)}, health ${d.account.csHealth}`, d.risks.length ? "At risk: usage down" : x.book.gaps.some((g) => g.oppId === d.opp.id) ? "Unknown: no usage data" : "On track");
    // Customers whose expansion this quarter shapes the next renewal.
    const tes = x.book.deals.find((d) => d.ramp);
    if (tes) { b.deal(tes); b.add(L("fact", `${tes.account.name}: the current term ends ${day(tes.account.renewalDate!)}. The new ${tes.ramp!.contract.termMonths / 12}-year contract starts at ${amountIn(tes.value, tes.opp.currency)} (${usd(tes.usd)}) in year 1.`, [...tes.cites, P(x, "crm_accounts", tes.account.id)], { opps: [tes.opp.id], keys: [`T10:${tes.opp.id}`], chips: [chipOf("T10")] })); }
    const orb = x.book.deals.find((d) => riskOf(d, "T1"));
    if (orb) { b.deal(orb); b.add(dealLine(x, orb, `${orb.account.name} renews ${day(orb.account.renewalDate!)}, and this expansion sets the price it renews at.`)); }
    const ald = x.book.deals.find((d) => riskOf(d, "T3"));
    if (ald) { b.deal(ald, false); b.add(L("risk", `${ald.account.name} renews ${day(ald.account.renewalDate!)}. ${riskText(riskOf(ald, "T3")!, ald)} Their CFO only joins at renewal time, so plan that meeting now.`, riskOf(ald, "T3")!.cites, { opps: [ald.opp.id], keys: [riskOf(ald, "T3")!.key], chips: [chipOf("T3")] })); }
    const grp = x.kb.data.contracts.find((c) => c.covers.length > 1);
    if (grp) { b.add(L("fact", `${grp.title.split(":")[0]}: one contract covers ${grp.covers.length} accounts, renewing ${day(grp.renewalDate)}.`, [P(x, "contracts", grp.id), P(x, "slack_messages", "SL-23")])); gDups(b); }
    gArr(b, "Renewal ARR basis");
  },
  qbr: (b) => {
    const x = b.x, q = x.book.quarter, won = x.kb.data.opportunities.filter((o) => o.stage === "Closed won" && quarterOf(o.closeDate) === q), lost = x.kb.data.opportunities.filter((o) => o.stage === "Closed lost" && quarterOf(o.closeDate) === q);
    b.add(L("lead", `${q.slice(5)} in review: ${won.length} deals won, ${lost.length} lost. The Commit the evidence supports is ${usd(x.book.commit)}.`, [...won.map((o) => P(x, "crm_opportunities", o.id)), P(x, "crm_opportunities", x.crm.commit.id)]));
    gArr(b);
    const bk = x.kb.data.glossary.find((g) => g.key === "bookings")!.definitions.find((d) => d.status === "approved")!;
    b.add(L("fact", `Bookings (approved definition, with services and fees): ${usd(newArr(x.kb.data, "sales").total)}.`, [P(x, "glossary", `bookings:${bk.id}`), ...won.map((o) => P(x, "finance_billing", `BK-${o.id}`))]));
    gCommit(b); gDups(b); gPipeline(b); gForecast(b); gUsage(b); gGaps(b);
  },
};
const GENERIC: Record<SkillId, Build> = {
  "forecast-prep": (b) => { b.add(L("lead", `Commit is ${num(b.x.crm.commit.total)} across ${b.x.crm.open.filter((k) => k.category === "Commit").length} deals.`, [P(b.x, "crm_opportunities", b.x.crm.commit.id)])); cCommit(b); cBestCase(b); cPipeline(b); cArr(b); cRenewals(b); },
  "deal-risk": (b) => {
    const x = b.x, big = x.crm.open.filter((k) => k.category !== "Pipeline").sort((a, c) => c.opp.amount - a.opp.amount);
    b.add(L("lead", "The biggest deals closing this quarter carry the most risk.", big.slice(0, 3).map((k) => k.cite)));
    for (const k of big) {
      b.crmDeal(k.opp);
      const blank = !k.opp.meddpicc.economicBuyer, stale = staleDays(x.kb.data, k.opp) > STALE_DAYS;
      b.add(L(blank || stale ? "risk" : "fact", `${short(k.opp)}: ${amountIn(k.opp.amount, k.opp.currency)}, ${k.opp.stage}, closes ${day(k.opp.closeDate)}.${blank ? " The economic buyer is blank." : ""}${stale ? " The next step is stale." : ""}`, [k.cite], { opps: [k.opp.id], keys: blank ? [`T3:${k.opp.id}`] : [] }));
      b.row(short(k.opp), `${amountIn(k.opp.amount, k.opp.currency)}, ${k.opp.stage}, ${day(k.opp.closeDate)}`, "No check");
    }
    cPipeline(b); cRenewals(b); cArr(b, "ARR on these deals");
  },
  renewal: (b) => {
    const x = b.x;
    b.add(L("lead", `${x.crm.open.filter((k) => k.opp.type === "Renewal").length} renewals before year end.`, x.crm.open.filter((k) => k.opp.type === "Renewal").map((k) => k.cite)));
    cRenewals(b);
    for (const k of x.crm.open.filter((c) => c.opp.type === "Renewal")) b.row(x.kb.data.accounts.find((a) => a.id === k.opp.accountId)!.name, `${usd(k.opp.amount)}, health ${x.kb.data.accounts.find((a) => a.id === k.opp.accountId)!.csHealth}`, "On track");
    for (const k of x.crm.open.filter((c) => c.category === "Commit")) {
      b.crmDeal(k.opp);
      const a = x.kb.data.accounts.find((c) => c.id === k.opp.accountId)!, blank = !k.opp.meddpicc.economicBuyer;
      b.add(L(blank ? "risk" : "fact", `${a.name}${a.renewalDate ? ` renews ${day(a.renewalDate)}` : ""}. ${k.opp.type} ${amountIn(k.opp.amount, k.opp.currency)} closes ${day(k.opp.closeDate)}.${blank ? " The economic buyer field is blank." : ""}`, [k.cite, x.crm.account(a.id)], { opps: [k.opp.id], keys: blank ? [`T3:${k.opp.id}`] : [] }));
    }
    cPipeline(b); cArr(b, "Renewal ARR basis");
  },
  qbr: (b) => {
    const x = b.x;
    b.add(L("lead", `${x.crm.quarter.slice(5)} in review: ${x.crm.won.length} deals won for ${usd(x.crm.wonTotal)}. Commit is ${num(x.crm.commit.total)}.`, [...x.crm.won.map((o) => P(x, "crm_opportunities", o.id)), P(x, "crm_opportunities", x.crm.commit.id)]));
    cArr(b); cCommit(b); cPipeline(b); cRenewals(b);
  },
};

export function runSkill(x: Ctx, id: SkillId, mode: Mode): Answer {
  const b = new Brief(x);
  (mode === "grounded" ? GROUNDED : GENERIC)[id](b);
  const skill = SKILLS.find((s) => s.id === id)!, name = skill.name;
  const recall = mode === "grounded" ? recallPassages(x.kb, `${name}. ${skill.blurb}`) : { lit: [], tokensSent: 0, tokensEverything: 0 };
  const a = finish(x.kb, { id, title: name, mode, lines: b.lines, abstentions: b.abstentions, claims: b.claims, table: { columns: ["Deal", "CRM says", mode === "grounded" ? "Evidence says" : "Checked against"], rows: b.table } }, recall);
  // Grounded skills send what they cite; generic ones send the CRM export.
  if (mode === "generic") {
    const crm = x.kb.passages.filter((p) => p.source.startsWith("crm_"));
    a.tokens = { sent: crm.reduce((n, p) => n + tokens(p.text), 0), everything: x.kb.passages.reduce((n, p) => n + tokens(p.text), 0) };
  }
  return a;
}
