/** CRM accounts, partners and the Keyline Identity people who own them. All fictional. */
import type { Account, Partner, SourceMeta, User } from "../types";

export const META: SourceMeta = { id: "crm_accounts", title: "CRM accounts", system: "CRM", owner: "RevOps (Rae Lind)", updated: "2025-09-23", icon: "🏢" };

export const USERS: User[] = [
  { id: "u-alex", name: "Alex Abara", title: "Account Executive", team: "NA Enterprise", territory: "NA East", managerId: "u-mo" },
  { id: "u-cam", name: "Cam Costa", title: "Account Executive", team: "NA Mid-Market", territory: "NA West", managerId: "u-mo" },
  { id: "u-bri", name: "Bri Berg", title: "Account Executive", team: "EMEA Enterprise", territory: "EMEA", managerId: "u-noor" },
  { id: "u-dani", name: "Dani Dahl", title: "Account Executive", team: "APAC", territory: "APAC", managerId: "u-noor" },
  { id: "u-mo", name: "Mo Marsh", title: "Sales Manager, North America", team: "NA Sales", territory: null, managerId: "u-val" },
  { id: "u-noor", name: "Noor Nakai", title: "Sales Manager, International", team: "International Sales", territory: null, managerId: "u-val" },
  { id: "u-val", name: "Val Holm", title: "VP Sales", team: "Sales leadership", territory: null, managerId: "u-pat" },
  { id: "u-pat", name: "Pat Price", title: "Chief Revenue Officer", team: "Revenue leadership", territory: null, managerId: null },
  { id: "u-lea", name: "Lea Moreau", title: "Director, Corporate Finance", team: "Finance", territory: null, managerId: null },
  { id: "u-rae", name: "Rae Lind", title: "RevOps Lead", team: "Revenue Operations", territory: null, managerId: "u-pat" },
  { id: "u-ines", name: "Ines Iqbal", title: "CS Operations Lead", team: "Customer Success", territory: null, managerId: "u-pat" },
  { id: "u-gia", name: "Gia Gold", title: "Product Marketing Manager", team: "Product Marketing", territory: null, managerId: null },
];

export const PARTNERS: Partner[] = [
  { id: "p-brightpath", name: "Brightpath Partners", kind: "Reseller" },
  { id: "p-northgate", name: "Northgate Alliances", kind: "Referral" },
];

export const ACCOUNTS: Account[] = [
  { id: "acc-orbitline", name: "Orbitline Logistics", region: "NA", currency: "USD", industry: "Logistics", parentId: null, ownerId: "u-alex", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2026-06-30" },
  { id: "acc-meridian", name: "Meridian Health Partners", region: "NA", currency: "USD", industry: "Healthcare", parentId: null, ownerId: "u-cam", csOwnerId: "u-ines", customer: true, csHealth: "yellow", csHealthUpdated: "2025-09-01", renewalDate: "2026-03-31" },
  { id: "acc-tessaro", name: "Tessaro Bank", region: "EMEA", currency: "EUR", industry: "Banking", parentId: null, ownerId: "u-bri", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2025-09-30" },
  { id: "acc-sundara", name: "Sundara Hotels", region: "APAC", currency: "INR", industry: "Hospitality", parentId: null, ownerId: "u-dani", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2026-04-30" },
  { id: "acc-bluefin", name: "Bluefin Payments", region: "NA", currency: "USD", industry: "Payments", parentId: null, ownerId: "u-cam", csOwnerId: "u-ines", customer: true, csHealth: "yellow", csHealthUpdated: "2025-08-25", renewalDate: "2025-12-15" },
  { id: "acc-alder", name: "Alder & Pike Insurance", region: "NA", currency: "USD", industry: "Insurance", parentId: null, ownerId: "u-alex", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2026-02-28" },
  { id: "acc-halcyon", name: "Halcyon Retail Group", region: "NA", currency: "USD", industry: "Retail", parentId: null, ownerId: "u-cam", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2027-06-30" },
  { id: "acc-halcyon-online", name: "Halcyon Online", region: "NA", currency: "USD", industry: "Retail", parentId: "acc-halcyon", ownerId: "u-cam", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2027-06-30" },
  { id: "acc-juniper", name: "Juniper Freight", region: "NA", currency: "USD", industry: "Logistics", parentId: null, ownerId: "u-alex", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-15", renewalDate: "2025-11-23" },
  { id: "acc-cedarline", name: "Cedarline Manufacturing", region: "NA", currency: "USD", industry: "Manufacturing", parentId: null, ownerId: "u-alex", csOwnerId: null, customer: false, csHealth: null, csHealthUpdated: null, renewalDate: null },
  { id: "acc-nimbus", name: "Nimbus Media", region: "EMEA", currency: "EUR", industry: "Media", parentId: null, ownerId: "u-bri", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2026-09-30" },
  { id: "acc-lumen", name: "Lumen Grid Energy", region: "APAC", currency: "USD", industry: "Energy", parentId: null, ownerId: "u-dani", csOwnerId: "u-ines", customer: true, csHealth: "green", csHealthUpdated: "2025-09-01", renewalDate: "2026-07-14" },
];
