/**
 * The reconciled book: every open deal valued the way the playbook says (USD at the dated rate,
 * this year's contract value, each deal once), placed in the forecast category its evidence
 * supports, with its risks and the passages behind them. Also the CRM-only view, which is all a
 * generic assistant gets: stages, amounts and close dates as entered, and the CRM's own rollups.
 */
import { approvedArr, newArr, type ArrDef, type LearnedRule } from "./glossary";
import { cite, pid, type Cite, type RevenueKB } from "./kb";
import { closeEvidence, detectAll, duplicateGroups, type TrapFinding, type TrapId } from "./traps";
import { contractFor, day, daysBetween, ebMet, isOpen, nextQuarter, paperKnown, quarterOf, rampYear, toUsd, usageTrend } from "./rules";
import type { Account, Contract, FxRate, Opportunity, RampYear, User } from "./types";

export type Category = "Commit" | "Best case" | "Pipeline";
export interface Risk { key: string; trap: TrapId | null; text: string; cites: Cite[]; facts: Record<string, string | number> }
export interface Deal {
  opp: Opportunity; account: Account; owner: User;
  /** This year's contract value in the deal currency: CRM amount, unless a ramp says less. */
  value: number;
  usd: number;
  rate: FxRate | null;
  ramp: { contract: Contract; year: RampYear } | null;
  /** The close date the evidence supports, and its quarter. */
  close: string; quarter: string;
  crmCategory: Category;
  category: Category;
  dupOf: string | null;
  /** Something in the sources puts this deal's number in doubt. */
  atRisk: boolean;
  risks: Risk[];
  /** The CRM record, plus the rate and contract its value rests on. */
  cites: Cite[];
}
export interface Gap { topic: string; accountId: string; oppId: string | null; missing: string; owner: string; team: string; cites: Cite[] }
export interface Book {
  quarter: string; next: string;
  deals: Deal[];
  /** Open deals, each counted once. */
  counted: Deal[];
  commit: number; bestCase: number; pipeline: number; atRisk: number;
  coverage: { pipeline: number; quota: number; ratio: number; deals: Deal[]; cites: Cite[] };
  arr: { approved: ArrDef | null; finance: number; sales: number; value: number | null };
  findings: Record<TrapId, TrapFinding>;
  gaps: Gap[];
}

const sum = (ds: Deal[]) => Math.round(ds.reduce((n, d) => n + d.usd, 0) * 100) / 100;

/** CRM's forecast category: the stage, and whether the close date is this quarter. */
function crmCategory(o: Opportunity, quarter: string): Category {
  if (quarterOf(o.closeDate) !== quarter) return "Pipeline";
  return o.stage === "Commit" ? "Commit" : o.stage === "Negotiation" ? "Best case" : "Pipeline";
}

/** This year's contract value (PB-08): a ramp's current year, plus any services and fees. */
export function thisYearValue(kb: RevenueKB, o: Opportunity) {
  const c = contractFor(kb.data, o), year = c && isOpen(o) ? rampYear(c, kb.data.asOf) : null;
  return year ? { value: year.amount + o.services + o.oneTime, ramp: { contract: c!, year } } : { value: o.amount, ramp: null };
}

/** Customers with an open renewal whose usage feed has gone quiet: nobody can say how they are doing. */
export function usageGaps(kb: RevenueKB): Gap[] {
  const d = kb.data, own = d.owners.find((o) => o.id === "OWN-usage")!;
  return d.opportunities.filter((o) => isOpen(o) && o.type === "Renewal").flatMap((o) => {
    const tr = usageTrend(d, o.accountId);
    const last = tr?.lastWeek ?? null;
    if (last && daysBetween(last, d.asOf) <= 14) return [];
    const a = d.accounts.find((x) => x.id === o.accountId)!;
    const said = kb.passages.filter((p) => p.accounts.includes(a.id) && p.topics.includes("usage") && p.source !== "product_usage" && p.source !== "crm_accounts").slice(0, 2);
    return [{
      topic: `${a.id.replace("acc-", "")}-usage`, accountId: a.id, oppId: o.id,
      missing: last ? `Usage data for ${a.name} stops after the week of ${day(last)}.` : `There is no usage data for ${a.name}.`,
      owner: own.owner, team: own.team,
      cites: [...(tr ? [cite(kb, pid("product_usage", `wau:${a.id}`))] : []), ...said.map((p) => cite(kb, p.id)), cite(kb, pid("playbook_rules", own.id))],
    }];
  });
}

export function buildBook(kb: RevenueKB, rules: LearnedRule[] = []): Book {
  const d = kb.data, q = quarterOf(d.asOf), next = nextQuarter(q);
  const findings = detectAll(kb);
  const dupOf = new Map<string, string>();
  for (const g of duplicateGroups(kb)) for (const x of g.dups) dupOf.set(x.opp.id, g.keep.id);
  const item = (t: TrapId, entity: string) => findings[t].items.find((i) => i.entity === entity);

  const deals: Deal[] = d.opportunities.filter(isOpen).map((o) => {
    const account = d.accounts.find((a) => a.id === o.accountId)!, owner = d.users.find((u) => u.id === o.ownerId)!;
    const { value, ramp } = thisYearValue(kb, o);
    const { usd, rate } = toUsd(d, value, o.currency, d.asOf);
    const ev = closeEvidence(kb, o);
    const close = ev?.date ?? o.closeDate, quarter = quarterOf(close);
    const risks: Risk[] = [];
    const push = (t: TrapId, key: string, it: TrapFinding["items"][number]) => risks.push({ key, trap: t, text: it.detail, cites: it.cites, facts: it.facts });
    const t1 = item("T1", o.id), t2 = item("T2", o.id), t3 = item("T3", o.id), t4 = item("T4", o.id), t6 = item("T6", o.id), t10 = item("T10", o.id);
    if (t1) push("T1", `T1:${o.id}`, t1);
    if (t2) push("T2", `T2:${o.id}`, t2);
    if (t3) push("T3", `T3:${o.id}`, t3);
    if (t4) push("T4", `T4:${o.id}`, t4);
    if (t6) push("T6", `T6:${o.id}`, t6);
    if (t10) push("T10", `T10:${o.id}`, t10);
    const t7 = o.type === "Renewal" ? item("T7", o.accountId) : undefined;
    if (t7) push("T7", `T7:${o.accountId}`, t7);

    // PB-02 and PB-06: Commit needs a met economic buyer, a known paper process and a champion who is still there.
    const crm = crmCategory(o, q);
    let category: Category = quarter !== q ? "Pipeline" : crm;
    if (category === "Commit" && (!ebMet(d, o).met || !paperKnown(o) || (t6 && Number(t6.facts.championLeft)))) category = "Best case";
    const cites = [
      cite(kb, pid("crm_opportunities", o.id)),
      ...(rate ? [cite(kb, pid("finance_billing", rate.id))] : []),
      ...(ramp ? [cite(kb, pid("contracts", ramp.contract.id))] : []),
    ];
    const atRisk = (crm !== "Pipeline" && (category !== crm || !!t6)) || !!t7;
    return { opp: o, account, owner, value, usd, rate, ramp, close, quarter, crmCategory: crm, category, dupOf: dupOf.get(o.id) ?? null, atRisk, risks, cites };
  });
  const counted = deals.filter((x) => !x.dupOf);

  // PB-09: next quarter's new business and expansion, in USD, each deal once, against quota.
  const covDeals = counted.filter((x) => x.quarter === next && x.opp.type !== "Renewal");
  const quota = d.quotas.find((x) => x.period === next)!;
  const covPipe = sum(covDeals);

  const approved = approvedArr(d, rules);
  const fin = newArr(d, "finance").total, sal = newArr(d, "sales").total;
  return {
    quarter: q, next, deals, counted,
    commit: sum(counted.filter((x) => x.quarter === q && x.category === "Commit")),
    bestCase: sum(counted.filter((x) => x.quarter === q && x.category === "Best case")),
    pipeline: sum(counted),
    atRisk: sum(counted.filter((x) => x.crmCategory !== "Pipeline" && x.atRisk && x.opp.type !== "Renewal")),
    coverage: { pipeline: covPipe, quota: quota.amount ?? 0, ratio: Math.round((covPipe / (quota.amount || 1)) * 100) / 100, deals: covDeals, cites: [cite(kb, pid("playbook_rules", "PB-09")), cite(kb, pid("playbook_rules", quota.id))] },
    arr: { approved, finance: fin, sales: sal, value: approved ? (approved === "finance" ? fin : sal) : null },
    findings, gaps: usageGaps(kb),
  };
}

/** What a CRM-only assistant sees: amounts as entered, CRM categories and close dates, the CRM's rollups. */
export function crmView(kb: RevenueKB) {
  const d = kb.data, q = quarterOf(d.asOf), next = nextQuarter(q);
  const open = d.opportunities.filter(isOpen).map((o) => ({ opp: o, category: crmCategory(o, q), cite: cite(kb, pid("crm_opportunities", o.id)) }));
  const rollup = (id: string) => d.rollups.find((r) => r.id === id)!;
  const won = d.opportunities.filter((o) => o.stage === "Closed won" && quarterOf(o.closeDate) === q);
  return {
    quarter: q, next, open,
    commit: rollup("RPT-Q3-COMMIT"), bestCase: rollup("RPT-Q3-BEST"), pipeline: rollup("RPT-OPEN"),
    won, wonTotal: won.reduce((n, o) => n + o.amount, 0),
    nextQuarter: open.filter((x) => quarterOf(x.opp.closeDate) === next),
    cite: (id: string) => cite(kb, pid("crm_opportunities", id)),
    account: (id: string) => cite(kb, pid("crm_accounts", id)),
  };
}
