/** Contract summaries: term, ramp schedule, renewal date and whether they are signed. */
import type { Contract, SourceMeta } from "../types";

export const META: SourceMeta = { id: "contracts", title: "Contracts", system: "Contract repository", owner: "Legal (Deal desk)", updated: "2025-09-19", icon: "✍️" };

export const CONTRACTS: Contract[] = [
  {
    id: "CTR-TESSARO-2025", accountId: "acc-tessaro", oppId: "OPP-108", title: "Tessaro Bank: customer identity platform", currency: "EUR",
    start: "2025-10-01", termMonths: 36, annualValue: 400000,
    ramp: [
      { year: 1, from: "2025-10-01", to: "2026-09-30", amount: 240000 },
      { year: 2, from: "2026-10-01", to: "2027-09-30", amount: 320000 },
      { year: 3, from: "2027-10-01", to: "2028-09-30", amount: 400000 },
    ],
    renewalDate: "2028-09-30", status: "unsigned", signedDate: null, covers: ["acc-tessaro"], note: "Draft v3 sent 19 Sep. Signature planned by 30 Sep.",
  },
  {
    id: "CTR-JUNIPER-2024", accountId: "acc-juniper", oppId: "OPP-112", title: "Juniper Freight: dispatch identity", currency: "USD",
    start: "2024-11-24", termMonths: 12, annualValue: 210000, ramp: null,
    renewalDate: "2025-11-23", status: "signed", signedDate: "2024-11-20", covers: ["acc-juniper"], note: "Renews on 23 Nov 2025.",
  },
  {
    id: "CTR-BLUEFIN-2023", accountId: "acc-bluefin", oppId: "OPP-113", title: "Bluefin Payments: platform identity", currency: "USD",
    start: "2023-12-16", termMonths: 24, annualValue: 180000, ramp: null,
    renewalDate: "2025-12-15", status: "signed", signedDate: "2023-12-12", covers: ["acc-bluefin"], note: "Renews on 15 Dec 2025.",
  },
  {
    id: "CTR-HALCYON-2024", accountId: "acc-halcyon", oppId: null, title: "Halcyon Retail Group: group subscription", currency: "USD",
    start: "2024-07-01", termMonths: 36, annualValue: 150000, ramp: null,
    renewalDate: "2027-06-30", status: "signed", signedDate: "2024-06-25", covers: ["acc-halcyon", "acc-halcyon-online"], note: "Covers Halcyon Online as a group company.",
  },
  {
    id: "CTR-NIMBUS-2024", accountId: "acc-nimbus", oppId: null, title: "Nimbus Media: newsroom identity", currency: "EUR",
    start: "2024-10-01", termMonths: 24, annualValue: 120000,
    ramp: [
      { year: 1, from: "2024-10-01", to: "2025-09-30", amount: 90000 },
      { year: 2, from: "2025-10-01", to: "2026-09-30", amount: 120000 },
    ],
    renewalDate: "2026-09-30", status: "signed", signedDate: "2024-09-20", covers: ["acc-nimbus"], note: "Year 2 starts on 1 Oct 2025.",
  },
  {
    id: "CTR-CEDARLINE-2025", accountId: "acc-cedarline", oppId: "OPP-103", title: "Cedarline Manufacturing: plant access", currency: "USD",
    start: "2025-10-01", termMonths: 12, annualValue: 70000, ramp: null,
    renewalDate: "2026-09-30", status: "unsigned", signedDate: null, covers: ["acc-cedarline"], note: "PO 4471 issued. Signature on 26 Sep.",
  },
];
