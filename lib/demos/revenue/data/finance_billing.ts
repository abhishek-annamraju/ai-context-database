/** Finance: invoices, the bookings ledger, approved discounts and dated FX rates. */
import type { Approval, Booking, FxRate, Invoice, SourceMeta } from "../types";

export const META: SourceMeta = { id: "finance_billing", title: "Finance and billing", system: "ERP", owner: "Finance (Lea Moreau)", updated: "2025-09-23", icon: "🧾" };

export const INVOICES: Invoice[] = [
  { id: "INV-2024-1124", accountId: "acc-juniper", date: "2024-11-24", amount: 210000, currency: "USD", status: "paid", description: "Annual subscription, Nov 2024 to Nov 2025" },
  { id: "INV-2024-1216", accountId: "acc-bluefin", date: "2024-12-16", amount: 180000, currency: "USD", status: "paid", description: "Annual subscription, year 2" },
  { id: "INV-2024-1001", accountId: "acc-nimbus", date: "2024-10-01", amount: 90000, currency: "EUR", status: "paid", description: "Subscription year 1 (ramp)" },
  { id: "INV-2025-0701", accountId: "acc-halcyon", date: "2025-07-01", amount: 150000, currency: "USD", status: "paid", description: "Group subscription, year 2" },
  { id: "INV-2025-0720", accountId: "acc-lumen", date: "2025-07-20", amount: 150000, currency: "USD", status: "paid", description: "SSO: subscription 120,000 plus services 30,000" },
  { id: "INV-2025-0825", accountId: "acc-halcyon", date: "2025-08-25", amount: 75000, currency: "USD", status: "paid", description: "Loyalty app login: subscription 60,000 plus one-time setup 15,000" },
  { id: "INV-2025-0910", accountId: "acc-alder", date: "2025-09-10", amount: 110000, currency: "USD", status: "open", description: "SSO for brokers: subscription 90,000 plus services 20,000" },
];

/** Deals won this quarter, split the way Finance reports them. */
export const BOOKINGS: Booking[] = [
  { oppId: "OPP-120", accountId: "acc-lumen", closeDate: "2025-07-15", currency: "USD", subscription: 120000, services: 30000, oneTime: 0 },
  { oppId: "OPP-121", accountId: "acc-halcyon", closeDate: "2025-08-20", currency: "USD", subscription: 60000, services: 0, oneTime: 15000 },
  { oppId: "OPP-122", accountId: "acc-alder", closeDate: "2025-09-05", currency: "USD", subscription: 90000, services: 20000, oneTime: 0 },
];

export const APPROVALS: Approval[] = [
  { id: "APR-0908", oppId: "OPP-102", approvedPct: 10, approver: "Mo Marsh", approverRole: "Sales manager", date: "2025-09-08", note: "Standard expansion discount." },
  { id: "APR-0909", oppId: "OPP-110", approvedPct: 12, approver: "Noor Nakai", approverRole: "Sales manager", date: "2025-09-09", note: "Multi-site contractor access." },
  { id: "APR-0912", oppId: "OPP-101", approvedPct: 15, approver: "Mo Marsh", approverRole: "Sales manager", date: "2025-09-12", note: "Approved up to 15% for the fleet rollout." },
  { id: "APR-0915", oppId: "OPP-108", approvedPct: 18, approver: "Val Holm", approverRole: "VP Sales", date: "2025-09-15", note: "3-year commitment with ramp." },
];

/** `1 base = rate quote`, valid from `asOf`. Use the latest rate on or before the report date. */
export const FX: FxRate[] = [
  { id: "FX-EUR-0630", base: "EUR", quote: "USD", rate: 1.087, asOf: "2025-06-30" },
  { id: "FX-EUR-0901", base: "EUR", quote: "USD", rate: 1.161, asOf: "2025-09-01" },
  { id: "FX-EUR-0923", base: "EUR", quote: "USD", rate: 1.17, asOf: "2025-09-23" },
  { id: "FX-INR-0630", base: "USD", quote: "INR", rate: 85.7, asOf: "2025-06-30" },
  { id: "FX-INR-0901", base: "USD", quote: "INR", rate: 87.6, asOf: "2025-09-01" },
  { id: "FX-INR-0923", base: "USD", quote: "INR", rate: 88.2, asOf: "2025-09-23" },
];
