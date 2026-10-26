/** Slack messages from #deals, #forecast and #cs-escalations. Handles are left in on purpose: the PII scrubber removes them. */
import type { SlackMessage, SourceMeta } from "../types";

export const META: SourceMeta = { id: "slack_messages", title: "Slack messages", system: "Slack", owner: "Revenue team", updated: "2025-09-24", icon: "💬" };

export const SLACK: SlackMessage[] = [
  // #deals
  { id: "SL-01", channel: "#deals", author: "Cam Costa", date: "2025-09-11T09:12", text: "Heads up: Ravi left Meridian last week. We need a new champion there." },
  { id: "SL-02", channel: "#deals", author: "Alex Abara", date: "2025-09-12T16:40", text: "Alder & Pike moved to Commit. Owen says the IT Director can sign." },
  { id: "SL-03", channel: "#deals", author: "Cam Costa", date: "2025-09-19T11:05", text: "Brightpath registered Halcyon Online too. Same rollout as the Halcyon group deal." },
  { id: "SL-04", channel: "#deals", author: "Alex Abara", date: "2025-09-22T15:20", text: "Sent Orbitline quote v2 at 32% to hold the Sept 30 close." },
  { id: "SL-05", channel: "#deals", author: "Mo Marsh", date: "2025-09-22T15:48", text: "@alex.abara 32% needs CFO sign-off under the matrix. Who approved it?" },
  { id: "SL-06", channel: "#deals", author: "Alex Abara", date: "2025-09-23T17:02", text: "Orbitline CFO is fine with price. Procurement timing still open." },
  { id: "SL-07", channel: "#deals", author: "Bri Berg", date: "2025-09-16T13:30", text: "Tessaro agreed the ramp: 240k, 320k, 400k EUR over three years." },
  { id: "SL-08", channel: "#deals", author: "Dani Dahl", date: "2025-09-12T08:15", text: "Sundara will sign in rupees: INR 2.646 crore." },
  { id: "SL-09", channel: "#deals", author: "Alex Abara", date: "2025-09-23T18:10", text: "Cedarline PO is in. Signing Friday." },
  { id: "SL-10", channel: "#deals", author: "Bri Berg", date: "2025-09-15T10:00", text: "Nimbus add-on slipped to October." },
  // #forecast
  { id: "SL-11", channel: "#forecast", author: "Mo Marsh", date: "2025-09-17T17:30", text: "NA commit this week: Alex 1.0M, Cam 0. Alex includes Orbitline at full value." },
  { id: "SL-12", channel: "#forecast", author: "Alex Abara", date: "2025-09-24T09:05", text: "Submitting 1.2M commit this week." },
  { id: "SL-13", channel: "#forecast", author: "Mo Marsh", date: "2025-09-24T10:20", text: "Putting Alex at 1.05M." },
  { id: "SL-14", channel: "#forecast", author: "Rae Lind", date: "2025-09-24T11:00", text: "Reminder: CRM rollups do not convert currency." },
  { id: "SL-15", channel: "#forecast", author: "Pat Price", date: "2025-09-22T08:00", text: "Board pre-read is due Monday. I need a new ARR number we can defend." },
  { id: "SL-16", channel: "#forecast", author: "Rae Lind", date: "2025-09-10T14:25", text: "The sales QBR slide counts bookings including services as new ARR. Finance gets a different number." },
  { id: "SL-17", channel: "#forecast", author: "Noor Nakai", date: "2025-09-19T16:45", text: "International commit: Bri 400k for Tessaro, Dani 0. Sundara stays best case." },
  { id: "SL-18", channel: "#forecast", author: "Val Holm", date: "2025-09-24T12:30", text: "Q4 coverage looks thin outside Halcyon." },
  { id: "SL-19", channel: "#forecast", author: "Lea Moreau", date: "2025-09-09T09:00", text: "Reminder: board ARR excludes services and one-time fees. Questions to @lea.moreau." },
  // #cs-escalations
  { id: "SL-20", channel: "#cs-escalations", author: "Ines Iqbal", date: "2025-09-15T15:10", text: "Juniper health is still green in CRM, but dispatch logins keep falling." },
  { id: "SL-21", channel: "#cs-escalations", author: "Ines Iqbal", date: "2025-09-22T16:00", text: "Juniper weekly active users dropped again. Renewal is 23 November." },
  { id: "SL-22", channel: "#cs-escalations", author: "Ines Iqbal", date: "2025-08-29T10:30", text: "Bluefin paused their usage export. No data until their warehouse move is done." },
  { id: "SL-23", channel: "#cs-escalations", author: "Ines Iqbal", date: "2025-09-05T11:45", text: "Halcyon Online users sit under the Halcyon group contract." },
  { id: "SL-24", channel: "#cs-escalations", author: "Ines Iqbal", date: "2025-09-18T09:40", text: "Meridian: still no reply since Ravi left." },
  { id: "SL-25", channel: "#cs-escalations", author: "Ines Iqbal", date: "2025-09-20T13:05", text: "Lumen Grid usage is up 12% this month." },
];
