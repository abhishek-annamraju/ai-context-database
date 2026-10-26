/**
 * Business meanings: which ARR definition is approved (none, until someone approves one in
 * Step 7), what each definition gives for new ARR this quarter, and the choices Step 1 offers for
 * ARR, Commit and bookings.
 */
import { contractFor, isOpen, quarterOf, rampYear } from "./rules";
import type { Opportunity, RevenueData } from "./types";

export type ArrDef = "finance" | "sales";
/** An approved rule, learned from feedback (Step 7). */
export interface LearnedRule { id: string; key: "arr"; value: ArrDef; text: string; approvedBy: string; date: string; from: string }

export const ARR_DEF_ID: Record<ArrDef, string> = { finance: "arr-finance", sales: "arr-sales" };
export const ARR_LABEL: Record<ArrDef, string> = { finance: "Finance definition (subscription only)", sales: "Sales slide definition (includes services)" };

/** The approved ARR definition: a learned rule wins; otherwise the glossary's approved one, if any. */
export function approvedArr(data: RevenueData, rules: LearnedRule[]): ArrDef | null {
  const learned = [...rules].reverse().find((r) => r.key === "arr");
  if (learned) return learned.value;
  const g = data.glossary.find((x) => x.key === "arr");
  const approved = g?.definitions.find((d) => d.status === "approved");
  return approved ? (approved.id === "arr-finance" ? "finance" : "sales") : null;
}

/** New ARR closed this quarter, under one definition, with the ledger rows it adds up. */
export function newArr(data: RevenueData, def: ArrDef, quarter = quarterOf(data.asOf)) {
  const rows = data.bookings.filter((b) => quarterOf(b.closeDate) === quarter).map((b) => ({
    oppId: b.oppId, value: def === "finance" ? b.subscription : b.subscription + b.services + b.oneTime,
  }));
  return { total: rows.reduce((n, r) => n + r.value, 0), rows };
}

/**
 * This year's ARR for an open deal, in the deal's currency. A ramped contract uses the current
 * contract year (PB-08); otherwise Finance counts the subscription and the Sales slide counts the
 * whole amount.
 */
export function dealArr(data: RevenueData, o: Opportunity, def: ArrDef) {
  const c = contractFor(data, o);
  const year = c && isOpen(o) ? rampYear(c, data.asOf) : null;
  if (year) return { value: year.amount + (def === "sales" ? o.services + o.oneTime : 0), ramp: { contract: c!, year } };
  return { value: def === "finance" ? o.amount - o.services - o.oneTime : o.amount, ramp: null };
}

/** Step 1's meaning choices: the competing definitions from the glossary. */
export function meaningChoices(data: RevenueData) {
  return (["arr", "commit", "bookings"] as const).map((key) => {
    const g = data.glossary.find((x) => x.key === key)!;
    return { key, term: g.term, status: g.status, options: g.definitions.map((d) => ({ id: d.id, text: d.text, team: d.team, owner: d.owner, status: d.status })) };
  });
}
