/** The sales playbook: approval matrix, forecast rules, quotas and who owns which data. */
import type { DataOwner, MatrixRow, PlaybookRule, Quota, SourceMeta } from "../types";

export const META: SourceMeta = { id: "playbook_rules", title: "Sales playbook", system: "Wiki", owner: "RevOps (Rae Lind)", updated: "2025-07-01", icon: "📘" };

export const PLAYBOOK: PlaybookRule[] = [
  { id: "PB-01", title: "Discount approvals", text: "Discounts up to 15% need a sales manager. Over 15% up to 20% need the VP Sales. Over 20% need the CFO.", owner: "Finance (Lea Moreau)", updated: "2025-07-01" },
  { id: "PB-02", title: "What Commit means", text: "A deal is Commit only when the economic buyer has been met and the paper process is known. Otherwise it is Best case at most.", owner: "VP Sales (Val Holm)", updated: "2025-07-01" },
  { id: "PB-03", title: "Close dates", text: "When a buyer's own words on a call or in an email give a later date than CRM, use the buyer's date.", owner: "VP Sales (Val Holm)", updated: "2025-07-01" },
  { id: "PB-04", title: "Count each deal once", text: "A deal counts once. Merge parent and subsidiary duplicates and partner registrations into the original opportunity.", owner: "RevOps (Rae Lind)", updated: "2025-07-01" },
  { id: "PB-05", title: "Currency", text: "Report in USD. Convert with the FX rate dated on or before the report date.", owner: "Finance (Lea Moreau)", updated: "2025-07-01" },
  { id: "PB-06", title: "Stale fields", text: "A next step older than 30 days is stale. A champion who has left must be replaced before Commit.", owner: "RevOps (Rae Lind)", updated: "2025-07-01" },
  { id: "PB-07", title: "Renewal risk", text: "If weekly active users fall more than 25% over 6 weeks, the renewal is at risk even when health is green.", owner: "CS Ops (Ines Iqbal)", updated: "2025-07-01" },
  { id: "PB-08", title: "Ramped contracts", text: "For a ramped contract, ARR is the current contract year's value, not the final year's.", owner: "Finance (Lea Moreau)", updated: "2025-07-01" },
  { id: "PB-09", title: "Coverage", text: "Next quarter's pipeline should be 3x next quarter's quota. Count new business and expansion only, in USD, each deal once.", owner: "RevOps (Rae Lind)", updated: "2025-07-01" },
  { id: "PB-10", title: "Quarters", text: "Quarters are calendar quarters. Q3 runs from 1 July to 30 September.", owner: "Finance (Lea Moreau)", updated: "2025-07-01" },
  { id: "PB-11", title: "Forecast overrides", text: "A manager who changes a rep's forecast must write down why.", owner: "VP Sales (Val Holm)", updated: "2025-07-01" },
];

export const MATRIX: MatrixRow[] = [
  { id: "MX-1", upToPct: 15, approverRole: "Sales manager", approver: "Mo Marsh or Noor Nakai" },
  { id: "MX-2", upToPct: 20, approverRole: "VP Sales", approver: "Val Holm" },
  { id: "MX-3", upToPct: 100, approverRole: "CFO", approver: "Keyline CFO" },
];

export const QUOTAS: Quota[] = [
  { id: "Q-2025-Q3", period: "2025-Q3", scope: "Company, new ARR", amount: 1200000, note: "Set in January 2025." },
  { id: "Q-2025-Q4", period: "2025-Q4", scope: "Company, new ARR", amount: 1200000, note: "Set in January 2025." },
  { id: "Q-2026", period: "2026", scope: "All regions", amount: null, note: "2026 quotas are not set yet. RevOps publishes them in December." },
];

export const OWNERS: DataOwner[] = [
  { id: "OWN-usage", topic: "Product usage data", owner: "Ines Iqbal", team: "CS Ops" },
  { id: "OWN-competitive", topic: "Competitor pricing", owner: "Gia Gold", team: "Product Marketing" },
  { id: "OWN-quota", topic: "Quotas", owner: "Rae Lind", team: "RevOps, with the CRO" },
  { id: "OWN-arr", topic: "ARR definition", owner: "Lea Moreau", team: "Finance" },
  { id: "OWN-crm", topic: "CRM hygiene", owner: "Rae Lind", team: "RevOps" },
];
