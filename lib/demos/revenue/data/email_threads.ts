/** Email threads. Addresses and phone numbers are left in on purpose: the PII scrubber removes them before anything reads the text. */
import type { EmailThread, SourceMeta } from "../types";

export const META: SourceMeta = { id: "email_threads", title: "Email threads", system: "Email", owner: "Each deal owner", updated: "2025-09-22", icon: "✉️" };

export const EMAILS: EmailThread[] = [
  {
    id: "EM-01", accountId: "acc-orbitline", oppId: "OPP-101", subject: "Legal review timing",
    messages: [
      { id: "EM-01-1", from: "dana.whit@orbitline.example", to: "alex.abara@keyline.example", date: "2025-09-19", body: "Our legal team will start the review in Q4. They will not sign off before mid November." },
    ],
  },
  {
    id: "EM-02", accountId: "acc-orbitline", oppId: "OPP-101", subject: "Revised quote v2",
    messages: [
      { id: "EM-02-1", from: "alex.abara@keyline.example", to: "dana.whit@orbitline.example", date: "2025-09-22", body: "Attached is quote v2 at 32% off list, valid until 30 September. Call me on +1 646 555 0199 with questions." },
    ],
  },
  {
    id: "EM-03", accountId: "acc-meridian", oppId: "OPP-104", subject: "Delivery failed: Revised MSA",
    messages: [
      { id: "EM-03-1", from: "mailer-daemon@meridianhp.example", to: "cam.costa@keyline.example", date: "2025-09-10", body: "Delivery failed. The mailbox for Ravi Menon (ravi.menon@meridianhp.example) no longer exists." },
    ],
  },
  {
    id: "EM-04", accountId: "acc-alder", oppId: "OPP-102", subject: "Signature plan",
    messages: [
      { id: "EM-04-1", from: "owen.pryce@alderpike.example", to: "alex.abara@keyline.example", date: "2025-09-19", body: "I will sign as IT Director. Our CFO does not need to be involved for this size." },
    ],
  },
  {
    id: "EM-05", accountId: "acc-tessaro", oppId: "OPP-108", subject: "Contract draft v3",
    messages: [
      { id: "EM-05-1", from: "bri.berg@keyline.example", to: "legal@tessaro.example", date: "2025-09-19", body: "Draft v3 is attached, with the 3-year ramp: EUR 240,000, then 320,000, then 400,000." },
    ],
  },
  {
    id: "EM-06", accountId: "acc-bluefin", oppId: "OPP-113", subject: "Usage reporting",
    messages: [
      { id: "EM-06-1", from: "ken.adair@bluefin.example", to: "ines.iqbal@keyline.example", date: "2025-08-28", body: "We paused the usage export while we change data warehouses. No date yet for turning it back on." },
    ],
  },
  {
    id: "EM-07", accountId: "acc-juniper", oppId: "OPP-112", subject: "Renewal kickoff",
    messages: [
      { id: "EM-07-1", from: "ines.iqbal@keyline.example", to: "sofia.ruiz@juniperfreight.example", date: "2025-09-15", body: "Let us plan your renewal for 23 November. Your health score looks good on our side." },
    ],
  },
  {
    id: "EM-08", accountId: "acc-halcyon-online", oppId: "OPP-107", subject: "Deal registration: Halcyon Online",
    messages: [
      { id: "EM-08-1", from: "deals@brightpath.example", to: "channel@keyline.example", date: "2025-09-19", body: "Registering the Halcyon Online store identity rollout for Brightpath Partners, USD 300,000, close 31 October." },
    ],
  },
  {
    id: "EM-09", accountId: null, oppId: null, subject: "ARR for board reporting",
    messages: [
      { id: "EM-09-1", from: "lea.moreau@keyline.example", to: "revenue-leaders@keyline.example", date: "2025-09-08", body: "For the board, ARR excludes services and one-time fees. Please use the finance ARR column in the bookings ledger." },
    ],
  },
  {
    id: "EM-10", accountId: "acc-cedarline", oppId: "OPP-103", subject: "PO issued",
    messages: [
      { id: "EM-10-1", from: "hana.ito@cedarline.example", to: "alex.abara@keyline.example", date: "2025-09-22", body: "PO 4471 is issued. We sign on 26 September." },
    ],
  },
];
