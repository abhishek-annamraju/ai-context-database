/**
 * The playbook as code: currency conversion with dated rates, the approval matrix, what Commit
 * requires, staleness, usage drops, contract ramps and calendar quarters. Pure functions over
 * the seed data; the trap detectors and the offline compiler both use them.
 */
import type { Contract, Currency, FxRate, MatrixRow, Opportunity, RevenueData } from "./types";

export const DAY = 86_400_000;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

/** Calendar quarters (PB-10): "2025-Q3". */
export const quarterOf = (d: string) => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
export const nextQuarter = (q: string) => { const y = Number(q.slice(0, 4)), n = Number(q.slice(-1)); return n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`; };

export const isOpen = (o: Opportunity) => !o.stage.startsWith("Closed");

// ------------------------------------------------------------------ currency (PB-05)
/** The latest rate for a currency dated on or before `onDate`. */
export function rateFor(data: RevenueData, currency: Currency, onDate: string): FxRate | null {
  if (currency === "USD") return null;
  const rows = data.fx.filter((f) => (f.base === currency || f.quote === currency) && f.asOf <= onDate).sort((a, b) => b.asOf.localeCompare(a.asOf));
  return rows[0] ?? null;
}
export function toUsd(data: RevenueData, amount: number, currency: Currency, onDate: string): { usd: number; rate: FxRate | null } {
  if (currency === "USD") return { usd: amount, rate: null };
  const rate = rateFor(data, currency, onDate);
  if (!rate) throw new Error(`No ${currency} rate on or before ${onDate}`);
  const usd = rate.base === currency ? amount * rate.rate : amount / rate.rate;
  return { usd: Math.round(usd * 100) / 100, rate };
}

// ------------------------------------------------------------------ discounts (PB-01)
export const requiredApprover = (matrix: MatrixRow[], pct: number) => [...matrix].sort((a, b) => a.upToPct - b.upToPct).find((m) => pct <= m.upToPct)!;
export const latestApproval = (data: RevenueData, oppId: string) =>
  data.approvals.filter((a) => a.oppId === oppId).sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;

// ------------------------------------------------------------------ Commit (PB-02)
/** Was the named economic buyer on a call or an email thread for this deal? */
export function ebMet(data: RevenueData, o: Opportunity) {
  const name = o.meddpicc.economicBuyer.split(",")[0].trim();
  if (!name) return { named: false, met: false, where: null as string | null };
  const call = data.calls.find((c) => c.oppId === o.id && c.participants.some((p) => p.name === name) && c.lines.some((l) => l.speaker === name));
  return { named: true, met: !!call, where: call ? call.id : null };
}
export const paperKnown = (o: Opportunity) => o.meddpicc.paperProcess.trim().length > 0;

// ------------------------------------------------------------------ staleness (PB-06)
export const STALE_DAYS = 30;
export const staleDays = (data: RevenueData, o: Opportunity) => daysBetween(o.nextStepUpdated, data.asOf);

// ------------------------------------------------------------------ usage (PB-07)
export const USAGE_DROP = 0.25;
export function usageTrend(data: RevenueData, accountId: string, weeks = 6) {
  const rows = data.usage.filter((u) => u.accountId === accountId).sort((a, b) => a.week.localeCompare(b.week));
  if (!rows.length) return null;
  const last = rows.at(-1)!, from = rows[Math.max(0, rows.length - 1 - weeks)];
  return { from, last, change: (last.wau - from.wau) / from.wau, lastWeek: last.week, weeks: rows.length };
}

// ------------------------------------------------------------------ ramps (PB-08)
export const contractFor = (data: RevenueData, o: Opportunity): Contract | null => data.contracts.find((c) => c.oppId === o.id) ?? null;
/** The contract year in force on a date, or the first year if the contract has not started yet. */
export function rampYear(c: Contract, onDate: string) {
  if (!c.ramp) return null;
  return c.ramp.find((r) => r.from <= onDate && onDate <= r.to) ?? (onDate < c.ramp[0].from ? c.ramp[0] : c.ramp.at(-1)!);
}

// ------------------------------------------------------------------ formatting for answers
export const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const usdShort = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2).replace(/\.?0+$/, "")}M` : Math.abs(n) >= 1e3 ? `$${Math.round(n / 1e3)}K` : usd(n));
export const amountIn = (n: number, c: Currency) => (c === "USD" ? usd(n) : `${c} ${Math.round(n).toLocaleString("en-US")}`);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2025-11-15" → "15 Nov 2025". */
export const day = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
export const pct = (x: number) => `${Math.round(x * 100)}%`;
