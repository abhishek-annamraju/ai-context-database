/** Call transcripts: short, speaker-labelled and timestamped. Phone numbers and initials are left in on purpose: the PII scrubber removes them. */
import type { Call, SourceMeta } from "../types";

export const META: SourceMeta = { id: "call_transcripts", title: "Call transcripts", system: "Call recorder", owner: "Sales enablement (Val Holm)", updated: "2025-09-23", icon: "🎙️" };

const KEYLINE = "Keyline Identity";

export const CALLS: Call[] = [
  {
    id: "CALL-01", accountId: "acc-orbitline", oppId: "OPP-101", date: "2025-09-23", title: "Orbitline: pricing and timeline",
    participants: [
      { name: "Alex Abara", org: KEYLINE, title: "Account Executive" },
      { name: "Dana Whit", org: "Orbitline Logistics", title: "VP IT Security" },
      { name: "Marcus Hale", org: "Orbitline Logistics", title: "CFO" },
    ],
    lines: [
      { t: "00:01:05", speaker: "Alex Abara", text: "Thanks for making time. I want to confirm price and timing for the fleet SSO rollout." },
      { t: "00:02:10", speaker: "Marcus Hale", text: "The business case works for us at this price." },
      { t: "00:04:45", speaker: "Marcus Hale", text: "But procurement cannot sign anything before November 15. Our vendor onboarding freeze runs until then." },
      { t: "00:06:30", speaker: "Dana Whit", text: "Legal also wants to review the data processing terms." },
      { t: "00:08:02", speaker: "Alex Abara", text: "Understood. I will send the revised quote today." },
      { t: "00:09:15", speaker: "Dana Whit", text: "We are also talking to Competitor X, but they have not sent pricing yet." },
      { t: "00:10:40", speaker: "Dana Whit", text: "If anything changes, call me on +1 415 555 0142." },
    ],
  },
  {
    id: "CALL-02", accountId: "acc-alder", oppId: "OPP-102", date: "2025-09-17", title: "Alder & Pike: signature plan",
    participants: [
      { name: "Alex Abara", org: KEYLINE, title: "Account Executive" },
      { name: "Owen Pryce", org: "Alder & Pike Insurance", title: "IT Director" },
    ],
    lines: [
      { t: "00:00:40", speaker: "Alex Abara", text: "Can we get your CFO on a short call before we sign?" },
      { t: "00:01:20", speaker: "Owen Pryce", text: "I cannot bring our CFO into this. She only joins at renewal time." },
      { t: "00:03:05", speaker: "Owen Pryce", text: "I will get the signature once legal is happy with the MSA." },
    ],
  },
  {
    id: "CALL-03", accountId: "acc-lumen", oppId: "OPP-110", date: "2025-09-09", title: "Lumen Grid: contractor access review",
    participants: [
      { name: "Dani Dahl", org: KEYLINE, title: "Account Executive" },
      { name: "Wei Chen", org: "Lumen Grid Energy", title: "COO" },
      { name: "Ivy Tan", org: "Lumen Grid Energy", title: "IT Lead" },
    ],
    lines: [
      { t: "00:02:00", speaker: "Wei Chen", text: "Budget is approved for contractor access this year." },
      { t: "00:05:30", speaker: "Ivy Tan", text: "Our security questionnaire is the last step." },
    ],
  },
  {
    id: "CALL-04", accountId: "acc-meridian", oppId: "OPP-104", date: "2025-08-06", title: "Meridian: MSA redlines",
    participants: [
      { name: "Cam Costa", org: KEYLINE, title: "Account Executive" },
      { name: "Ravi Menon", org: "Meridian Health Partners", title: "Director of IT" },
      { name: "Grace Lin", org: "Meridian Health Partners", title: "CIO" },
    ],
    lines: [
      { t: "00:01:10", speaker: "Grace Lin", text: "We want this live for clinicians before winter." },
      { t: "00:04:25", speaker: "Ravi Menon", text: "Send the revised MSA and I will walk it through with Grace and legal." },
      { t: "00:06:00", speaker: "Ravi Menon", text: "My assistant R. Okafor can book the follow-up." },
    ],
  },
  {
    id: "CALL-05", accountId: "acc-juniper", oppId: "OPP-112", date: "2025-09-10", title: "Juniper Freight: quarterly business review",
    participants: [
      { name: "Ines Iqbal", org: KEYLINE, title: "CS Operations Lead" },
      { name: "Sofia Ruiz", org: "Juniper Freight", title: "VP Operations" },
    ],
    lines: [
      { t: "00:03:15", speaker: "Sofia Ruiz", text: "A lot of our dispatch team moved to the new routing tool. Fewer people log in to your portal now." },
      { t: "00:05:40", speaker: "Ines Iqbal", text: "Let us look at which teams still need access before the renewal." },
    ],
  },
  {
    id: "CALL-06", accountId: "acc-tessaro", oppId: "OPP-108", date: "2025-09-16", title: "Tessaro Bank: contract terms",
    participants: [
      { name: "Bri Berg", org: KEYLINE, title: "Account Executive" },
      { name: "Klaus Werner", org: "Tessaro Bank", title: "CFO" },
      { name: "Elena Rossi", org: "Tessaro Bank", title: "Head of Digital" },
    ],
    lines: [
      { t: "00:02:30", speaker: "Klaus Werner", text: "We agree to the ramp: 240 thousand euros in year one, 320 in year two, 400 in year three." },
      { t: "00:04:10", speaker: "Klaus Werner", text: "Our procurement portal can sign by 30 September." },
    ],
  },
  {
    id: "CALL-07", accountId: "acc-sundara", oppId: "OPP-109", date: "2025-09-12", title: "Sundara Hotels: final pricing",
    participants: [
      { name: "Dani Dahl", org: KEYLINE, title: "Account Executive" },
      { name: "Vikram Shah", org: "Sundara Hotels", title: "CFO" },
      { name: "Anika Rao", org: "Sundara Hotels", title: "Head of Digital" },
    ],
    lines: [
      { t: "00:01:50", speaker: "Vikram Shah", text: "We will sign in rupees, at the amount you quoted." },
      { t: "00:03:20", speaker: "Anika Rao", text: "Signature is expected at the end of September. My number is +91 98200 41234." },
    ],
  },
  {
    id: "CALL-08", accountId: "acc-cedarline", oppId: "OPP-103", date: "2025-09-23", title: "Cedarline: signature",
    participants: [
      { name: "Alex Abara", org: KEYLINE, title: "Account Executive" },
      { name: "Hana Ito", org: "Cedarline Manufacturing", title: "COO" },
    ],
    lines: [
      { t: "00:00:55", speaker: "Hana Ito", text: "The PO is issued. We sign on 26 September." },
    ],
  },
  {
    id: "CALL-09", accountId: "acc-halcyon", oppId: "OPP-105", date: "2025-09-15", title: "Halcyon: store identity rollout",
    participants: [
      { name: "Cam Costa", org: KEYLINE, title: "Account Executive" },
      { name: "Lucas Ferreira", org: "Halcyon Retail Group", title: "Group CIO" },
      { name: "Mei Tan", org: "Halcyon Retail Group", title: "IT Director" },
    ],
    lines: [
      { t: "00:02:40", speaker: "Lucas Ferreira", text: "Halcyon Online is part of the group. This rollout is one project for both." },
      { t: "00:04:05", speaker: "Mei Tan", text: "Brightpath is helping us with the store rollout." },
    ],
  },
  {
    id: "CALL-10", accountId: "acc-bluefin", oppId: "OPP-113", date: "2025-08-27", title: "Bluefin: platform check-in",
    participants: [
      { name: "Ines Iqbal", org: KEYLINE, title: "CS Operations Lead" },
      { name: "Ken Adair", org: "Bluefin Payments", title: "Director of Platform" },
    ],
    lines: [
      { t: "00:01:30", speaker: "Ken Adair", text: "We are moving our usage reporting to a new data warehouse. You may not see data from us for a while." },
      { t: "00:03:10", speaker: "Ken Adair", text: "We have not started talking about the renewal yet." },
    ],
  },
];
