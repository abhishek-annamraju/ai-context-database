/** Step 3's change-event layer: what happened to one account, from every source, in time order. */
import type { Identity } from "./identity";
import type { RawData } from "./types";

export interface Event { ts: string; source: string; kind: string; text: string; ref: string }

export function timelineFor(raw: RawData, id: Identity, org: string, from = "2026-11-01", to = "2026-12-31"): Event[] {
  const e = id.byOrg.get(org);
  if (!e) return [];
  const out: Event[] = [];
  for (const f of raw.flags) if (!f.country || f.country === e.country) out.push({ ts: f.ts, source: "LaunchDarkly", kind: "flag", text: `${f.flag} turned ${f.change} (${f.target})`, ref: f.id });
  for (const c of raw.charges) if (c.customer && c.customer === e.ids.stripe) out.push({ ts: c.ts, source: "Stripe", kind: c.status === "declined" ? "payment_failed" : "payment", text: c.status === "declined" ? `Payment of $${Math.round(c.amount / 100).toLocaleString("en-US")} declined (${c.decline_code})` : `Payment of $${Math.round(c.amount / 100).toLocaleString("en-US")} succeeded`, ref: c.id });
  for (const t of raw.tickets) if (t.org_id === e.ids.zd) out.push({ ts: t.created, source: "Zendesk", kind: "ticket", text: `Ticket #${t.id}: ${t.subject}`, ref: `#${t.id}` });
  for (const c of raw.calls) if (c.org === org) out.push({ ts: c.ts, source: "Fathom", kind: "call", text: `${c.kind} call: “${c.lines[0]}”`, ref: c.id });
  return out.filter((x) => x.ts >= from && x.ts <= to).sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
}

/** All change events in a window, by source: the "timeline" layer's size. */
export function changeEventCount(raw: RawData, from: string, to: string) {
  const inW = (ts: string) => ts >= from && ts < to;
  return raw.flags.filter((f) => inW(f.ts)).length + raw.charges.filter((c) => inW(c.ts)).length + raw.tickets.filter((t) => inW(t.created)).length + raw.calls.filter((c) => inW(c.ts)).length + raw.log.filter((l) => inW(l.ts)).length;
}
