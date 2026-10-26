/**
 * CRM opportunities and the CRM's own rollup reports, as of 24 September 2025. The rollups add
 * `amount` as entered, whatever its currency: that is how the CRM report is built.
 */
import type { Meddpicc, Opportunity, Rollup, SourceMeta } from "../types";

export const META: SourceMeta = { id: "crm_opportunities", title: "CRM opportunities", system: "CRM", owner: "RevOps (Rae Lind)", updated: "2025-09-23", icon: "💼" };

const early = (champion = "", economicBuyer = ""): Meddpicc => ({
  metrics: "", economicBuyer, decisionCriteria: "", decisionProcess: "", paperProcess: "", identifyPain: "", champion, competition: "",
});

export const OPPORTUNITIES: Opportunity[] = [
  // ---- Q3, Commit
  {
    id: "OPP-101", name: "Orbitline: fleet SSO expansion", accountId: "acc-orbitline", ownerId: "u-alex", partnerId: null,
    type: "Expansion", stage: "Commit", amount: 476000, currency: "USD", services: 26000, oneTime: 0,
    closeDate: "2025-09-30", createdDate: "2025-06-10", nextStep: "Send revised quote v2", nextStepUpdated: "2025-09-22", lastUpdated: "2025-09-22",
    meddpicc: {
      metrics: "Cut driver onboarding from 3 days to 1", economicBuyer: "Marcus Hale, CFO", decisionCriteria: "SSO for the driver app, device trust",
      decisionProcess: "Security review done. Procurement, then legal.", paperProcess: "Procurement signs after CFO approval",
      identifyPain: "Shared driver logins", champion: "Dana Whit, VP IT Security", competition: "Competitor X",
    },
    quote: { version: 2, listPrice: 700000, discountPct: 32, date: "2025-09-22" },
    history: [
      { date: "2025-09-22", field: "Stage", from: "Negotiation", to: "Commit" },
      { date: "2025-09-22", field: "Discount", from: "15%", to: "32%" },
    ],
  },
  {
    id: "OPP-102", name: "Alder & Pike: workforce MFA", accountId: "acc-alder", ownerId: "u-alex", partnerId: null,
    type: "Expansion", stage: "Commit", amount: 351000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-09-26", createdDate: "2025-05-20", nextStep: "Confirm signature date with Owen", nextStepUpdated: "2025-09-19", lastUpdated: "2025-09-19",
    meddpicc: {
      metrics: "MFA for 2,600 staff before audit", economicBuyer: "", decisionCriteria: "Phishing-resistant MFA",
      decisionProcess: "IT Director approves", paperProcess: "Standard MSA, IT Director signs",
      identifyPain: "Audit finding on weak MFA", champion: "Owen Pryce, IT Director", competition: "",
    },
    quote: { version: 1, listPrice: 390000, discountPct: 10, date: "2025-09-08" },
    history: [{ date: "2025-09-12", field: "Stage", from: "Negotiation", to: "Commit" }],
  },
  {
    id: "OPP-103", name: "Cedarline: plant access", accountId: "acc-cedarline", ownerId: "u-alex", partnerId: null,
    type: "New business", stage: "Commit", amount: 70000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-09-29", createdDate: "2025-07-02", nextStep: "Countersign on 26 Sep", nextStepUpdated: "2025-09-23", lastUpdated: "2025-09-23",
    meddpicc: {
      metrics: "Badge-free access for 3 plants", economicBuyer: "Hana Ito, COO", decisionCriteria: "Works with existing badge readers",
      decisionProcess: "COO signs off", paperProcess: "PO 4471 issued, signature 26 Sep",
      identifyPain: "Lost badges", champion: "Leo Brandt, IT Manager", competition: "",
    },
    quote: { version: 1, listPrice: 70000, discountPct: 0, date: "2025-09-10" },
    history: [],
  },
  {
    id: "OPP-108", name: "Tessaro: customer identity platform, 3 years", accountId: "acc-tessaro", ownerId: "u-bri", partnerId: null,
    type: "Expansion", stage: "Commit", amount: 400000, currency: "EUR", services: 0, oneTime: 0,
    closeDate: "2025-09-30", createdDate: "2025-03-03", nextStep: "Countersign contract v3", nextStepUpdated: "2025-09-19", lastUpdated: "2025-09-19",
    meddpicc: {
      metrics: "Single login for 1.2 million banking customers", economicBuyer: "Klaus Werner, CFO", decisionCriteria: "PSD2 strong authentication",
      decisionProcess: "CFO and CISO sign off", paperProcess: "Procurement portal, signature by 30 Sep",
      identifyPain: "Customer login drop-off", champion: "Elena Rossi, Head of Digital", competition: "",
    },
    quote: { version: 3, listPrice: 487805, discountPct: 18, date: "2025-09-15" },
    history: [],
  },
  // ---- Q3, Best case (Negotiation)
  {
    id: "OPP-104", name: "Meridian: clinician SSO", accountId: "acc-meridian", ownerId: "u-cam", partnerId: null,
    type: "Expansion", stage: "Negotiation", amount: 260000, currency: "USD", services: 20000, oneTime: 0,
    closeDate: "2025-09-30", createdDate: "2025-04-14", nextStep: "Send revised MSA to Ravi", nextStepUpdated: "2025-08-08", lastUpdated: "2025-08-08",
    meddpicc: {
      metrics: "Clinician login under 5 seconds", economicBuyer: "Grace Lin, CIO", decisionCriteria: "Epic integration",
      decisionProcess: "CIO approves after legal", paperProcess: "MSA redlines with legal",
      identifyPain: "Clinicians share workstations", champion: "Ravi Menon, Director of IT", competition: "",
    },
    quote: null, history: [],
  },
  {
    id: "OPP-109", name: "Sundara: guest identity", accountId: "acc-sundara", ownerId: "u-dani", partnerId: null,
    type: "Expansion", stage: "Negotiation", amount: 26460000, currency: "INR", services: 0, oneTime: 0,
    closeDate: "2025-09-30", createdDate: "2025-05-05", nextStep: "Final pricing call", nextStepUpdated: "2025-09-12", lastUpdated: "2025-09-12",
    meddpicc: {
      metrics: "Guest app sign-in for 40 hotels", economicBuyer: "Vikram Shah, CFO", decisionCriteria: "Local data residency",
      decisionProcess: "CFO signs", paperProcess: "Signature end of September", identifyPain: "Guest account takeovers",
      champion: "Anika Rao, Head of Digital", competition: "",
    },
    quote: null, history: [],
  },
  {
    id: "OPP-110", name: "Lumen Grid: contractor access", accountId: "acc-lumen", ownerId: "u-dani", partnerId: null,
    type: "Expansion", stage: "Negotiation", amount: 140000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-09-30", createdDate: "2025-06-02", nextStep: "Security questionnaire", nextStepUpdated: "2025-09-16", lastUpdated: "2025-09-16",
    meddpicc: {
      metrics: "Contractor onboarding in 1 day", economicBuyer: "Wei Chen, COO", decisionCriteria: "Works offline at substations",
      decisionProcess: "COO approves", paperProcess: "Standard order form", identifyPain: "Contractor accounts never removed",
      champion: "Ivy Tan, IT Lead", competition: "",
    },
    quote: { version: 1, listPrice: 159091, discountPct: 12, date: "2025-09-09" },
    history: [],
  },
  // ---- Q4 pipeline
  {
    id: "OPP-105", name: "Halcyon: store identity rollout", accountId: "acc-halcyon", ownerId: "u-cam", partnerId: null,
    type: "Expansion", stage: "Proposal", amount: 300000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-10-31", createdDate: "2025-08-12", nextStep: "Pricing workshop", nextStepUpdated: "2025-09-15", lastUpdated: "2025-09-15",
    meddpicc: { ...early("Mei Tan, IT Director", "Lucas Ferreira, Group CIO"), decisionCriteria: "One rollout for every store brand" },
    quote: null, history: [],
  },
  {
    id: "OPP-106", name: "Halcyon Online: store identity rollout", accountId: "acc-halcyon-online", ownerId: "u-cam", partnerId: null,
    type: "Expansion", stage: "Proposal", amount: 300000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-10-31", createdDate: "2025-09-18", nextStep: "Pricing workshop", nextStepUpdated: "2025-09-18", lastUpdated: "2025-09-18",
    meddpicc: early("Mei Tan, IT Director", "Lucas Ferreira, Group CIO"),
    quote: null, history: [{ date: "2025-09-18", field: "Created", from: "", to: "Proposal" }],
  },
  {
    id: "OPP-107", name: "Brightpath: Halcyon identity rollout", accountId: "acc-halcyon-online", ownerId: "u-cam", partnerId: "p-brightpath",
    type: "Expansion", stage: "Proposal", amount: 300000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-10-31", createdDate: "2025-09-19", nextStep: "Partner registration review", nextStepUpdated: "2025-09-19", lastUpdated: "2025-09-19",
    meddpicc: early("", "Lucas Ferreira, Group CIO"),
    quote: null, history: [{ date: "2025-09-19", field: "Created", from: "", to: "Proposal" }],
  },
  {
    id: "OPP-111", name: "Nimbus: newsroom SSO add-on", accountId: "acc-nimbus", ownerId: "u-bri", partnerId: null,
    type: "Expansion", stage: "Proposal", amount: 60000, currency: "EUR", services: 0, oneTime: 0,
    closeDate: "2025-10-15", createdDate: "2025-07-21", nextStep: "Proposal review", nextStepUpdated: "2025-09-15", lastUpdated: "2025-09-15",
    meddpicc: early("Sam Okoro, CTO"), quote: null,
    history: [{ date: "2025-09-15", field: "Close date", from: "2025-09-30", to: "2025-10-15" }],
  },
  {
    id: "OPP-112", name: "Juniper: renewal 2026", accountId: "acc-juniper", ownerId: "u-alex", partnerId: null,
    type: "Renewal", stage: "Negotiation", amount: 210000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-11-23", createdDate: "2025-08-25", nextStep: "Renewal kickoff with Sofia", nextStepUpdated: "2025-09-15", lastUpdated: "2025-09-15",
    meddpicc: { ...early("Sofia Ruiz, VP Operations", "Sofia Ruiz, VP Operations"), paperProcess: "Same as last year" },
    quote: null, history: [],
  },
  {
    id: "OPP-113", name: "Bluefin: renewal 2026", accountId: "acc-bluefin", ownerId: "u-cam", partnerId: null,
    type: "Renewal", stage: "Evaluation", amount: 180000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-12-15", createdDate: "2025-08-18", nextStep: "Renewal planning call", nextStepUpdated: "2025-09-02", lastUpdated: "2025-09-02",
    meddpicc: early("Ken Adair, Director of Platform"), quote: null, history: [],
  },
  {
    id: "OPP-114", name: "Orbitline: warehouse badges", accountId: "acc-orbitline", ownerId: "u-alex", partnerId: null,
    type: "Expansion", stage: "Discovery", amount: 90000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-12-12", createdDate: "2025-09-03", nextStep: "Discovery call", nextStepUpdated: "2025-09-10", lastUpdated: "2025-09-10",
    meddpicc: early("Dana Whit, VP IT Security"), quote: null, history: [],
  },
  {
    id: "OPP-115", name: "Meridian: patient portal identity", accountId: "acc-meridian", ownerId: "u-cam", partnerId: null,
    type: "Expansion", stage: "Evaluation", amount: 150000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-11-28", createdDate: "2025-07-07", nextStep: "Demo for patient portal team", nextStepUpdated: "2025-09-05", lastUpdated: "2025-09-05",
    meddpicc: early("Grace Lin, CIO"), quote: null, history: [],
  },
  {
    id: "OPP-116", name: "Cedarline: supplier portal access", accountId: "acc-cedarline", ownerId: "u-alex", partnerId: null,
    type: "Expansion", stage: "Discovery", amount: 60000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-12-19", createdDate: "2025-09-08", nextStep: "Scope phase 2", nextStepUpdated: "2025-09-23", lastUpdated: "2025-09-23",
    meddpicc: early("Leo Brandt, IT Manager"), quote: null, history: [],
  },
  {
    id: "OPP-117", name: "Lumen Grid: OT identity", accountId: "acc-lumen", ownerId: "u-dani", partnerId: null,
    type: "Expansion", stage: "Discovery", amount: 200000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-12-10", createdDate: "2025-08-28", nextStep: "Site visit", nextStepUpdated: "2025-09-18", lastUpdated: "2025-09-18",
    meddpicc: early("Ivy Tan, IT Lead"), quote: null, history: [],
  },
  {
    id: "OPP-118", name: "Sundara: staff SSO phase 2", accountId: "acc-sundara", ownerId: "u-dani", partnerId: null,
    type: "Expansion", stage: "Evaluation", amount: 13230000, currency: "INR", services: 0, oneTime: 0,
    closeDate: "2025-11-20", createdDate: "2025-08-04", nextStep: "Pilot plan", nextStepUpdated: "2025-09-11", lastUpdated: "2025-09-11",
    meddpicc: early("Anika Rao, Head of Digital"), quote: null, history: [],
  },
  {
    id: "OPP-119", name: "Tessaro: branch kiosk identity", accountId: "acc-tessaro", ownerId: "u-bri", partnerId: null,
    type: "Expansion", stage: "Discovery", amount: 120000, currency: "EUR", services: 0, oneTime: 0,
    closeDate: "2025-12-15", createdDate: "2025-09-09", nextStep: "Kiosk vendor intro", nextStepUpdated: "2025-09-17", lastUpdated: "2025-09-17",
    meddpicc: early("Elena Rossi, Head of Digital"), quote: null, history: [],
  },
  // ---- closed this quarter
  {
    id: "OPP-120", name: "Lumen Grid: SSO", accountId: "acc-lumen", ownerId: "u-dani", partnerId: null,
    type: "Expansion", stage: "Closed won", amount: 150000, currency: "USD", services: 30000, oneTime: 0,
    closeDate: "2025-07-15", createdDate: "2025-03-10", nextStep: "Handover to CS", nextStepUpdated: "2025-07-15", lastUpdated: "2025-07-15",
    meddpicc: early("Ivy Tan, IT Lead", "Wei Chen, COO"), quote: null, history: [],
  },
  {
    id: "OPP-121", name: "Halcyon: loyalty app login", accountId: "acc-halcyon", ownerId: "u-cam", partnerId: null,
    type: "Expansion", stage: "Closed won", amount: 75000, currency: "USD", services: 0, oneTime: 15000,
    closeDate: "2025-08-20", createdDate: "2025-05-12", nextStep: "Handover to CS", nextStepUpdated: "2025-08-20", lastUpdated: "2025-08-20",
    meddpicc: early("Mei Tan, IT Director", "Lucas Ferreira, Group CIO"), quote: null, history: [],
  },
  {
    id: "OPP-122", name: "Alder & Pike: SSO for brokers", accountId: "acc-alder", ownerId: "u-alex", partnerId: null,
    type: "Expansion", stage: "Closed won", amount: 110000, currency: "USD", services: 20000, oneTime: 0,
    closeDate: "2025-09-05", createdDate: "2025-04-01", nextStep: "Handover to CS", nextStepUpdated: "2025-09-05", lastUpdated: "2025-09-05",
    meddpicc: early("Owen Pryce, IT Director"), quote: null, history: [],
  },
  {
    id: "OPP-123", name: "Nimbus: legacy migration", accountId: "acc-nimbus", ownerId: "u-bri", partnerId: null,
    type: "Expansion", stage: "Closed lost", amount: 80000, currency: "EUR", services: 0, oneTime: 0,
    closeDate: "2025-08-29", createdDate: "2025-04-22", nextStep: "", nextStepUpdated: "2025-08-29", lastUpdated: "2025-08-29",
    meddpicc: early("Sam Okoro, CTO"), quote: null, history: [],
  },
  {
    id: "OPP-124", name: "Meridian: lab access", accountId: "acc-meridian", ownerId: "u-cam", partnerId: null,
    type: "Expansion", stage: "Closed lost", amount: 40000, currency: "USD", services: 0, oneTime: 0,
    closeDate: "2025-07-30", createdDate: "2025-03-18", nextStep: "", nextStepUpdated: "2025-07-30", lastUpdated: "2025-07-30",
    meddpicc: early("Ravi Menon, Director of IT"), quote: null, history: [],
  },
];

const sum = (ids: string[]) => ids.reduce((n, id) => n + OPPORTUNITIES.find((o) => o.id === id)!.amount, 0);
const ROLLUP_IDS = {
  commit: ["OPP-101", "OPP-102", "OPP-103", "OPP-108"],
  bestCase: ["OPP-104", "OPP-109", "OPP-110"],
  pipeline: OPPORTUNITIES.filter((o) => !o.stage.startsWith("Closed")).map((o) => o.id),
};
export const ROLLUPS: Rollup[] = [
  { id: "RPT-Q3-COMMIT", name: "Q3 Commit rollup", asOf: "2025-09-24", currency: "USD", oppIds: ROLLUP_IDS.commit, total: sum(ROLLUP_IDS.commit) },
  { id: "RPT-Q3-BEST", name: "Q3 Best case rollup", asOf: "2025-09-24", currency: "USD", oppIds: ROLLUP_IDS.bestCase, total: sum(ROLLUP_IDS.bestCase) },
  { id: "RPT-OPEN", name: "Open pipeline rollup", asOf: "2025-09-24", currency: "USD", oppIds: ROLLUP_IDS.pipeline, total: sum(ROLLUP_IDS.pipeline) },
];
