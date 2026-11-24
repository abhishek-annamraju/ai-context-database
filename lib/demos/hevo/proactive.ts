/**
 * Step 6: proactive intelligence. Nex, the context layer's voice, tells each person what changed, on
 * their channel, at their time (context/delivery.json). A message that depends on a metric waits until
 * that metric is trustworthy. Asking still works: each message carries a follow-up, answered by the
 * same engine.
 */
import { ask, callList, dashboardWrong, funnelSpend, regionSlip, vendorUsage, weeklyChanges, type Card, type Ctx } from "./answer";
import { metricTrust, openAt } from "./health";
import { daysBetween, when } from "./types";

/** "2026-11-16 08:40" + 5 → "2026-11-16 08:45" (same day only). */
const addMin = (ts: string, m: number) => { const t = Number(ts.slice(11, 13)) * 60 + Number(ts.slice(14, 16)) + m; return `${ts.slice(0, 11)}${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
/** A short check after a fix, before a held message goes out. */
export const VERIFY_MIN = 5;

export interface Push {
  id: "rep" | "manager" | "marketing" | "cfo" | "procurement" | "de";
  person: string; name: string; role: string; channel: string;
  scheduled: string; sent: string; held?: { until: string; why: string };
  why: string; card: Card; followUp: { q: string; card: Card };
  alerts?: { ts: string; text: string }[]; quiet?: string;
}

export function deliveries(ctx: Ctx, day = "2026-11-16"): Push[] {
  const { raw, id } = ctx;
  const person = (pid: string) => raw.company.people.find((p) => p.id === pid)!;
  const flag = raw.flags.find((f) => f.flag === "new_checkout_v2" && f.change === "on")!;
  const out: Push[] = [];
  for (const d of raw.delivery) {
    const p = person(d.person), base = { person: d.person, name: p.name, role: d.role, channel: d.channel };
    if (d.person === "marketing") {
      const at = `${day} ${d.at}`, card = funnelSpend(ctx, d.person, "Your India funnel this morning", at);
      out.push({ id: "marketing", ...base, scheduled: at, sent: at, card,
        why: `India's cost per upgrade jumped from $${card.facts.cpuBefore} to $${card.facts.cpuAfter} since Friday, and “${card.facts.campaign}” is still spending.`,
        followUp: { q: "Which campaign should I pause?", card: ask(ctx, d.person, "Which campaign should I pause?", "campaignPause", {}, at) } });
      continue;
    }
    if (d.person === "procurement") {
      const at = `${day} ${d.at}`, card = vendorUsage(ctx, d.person, "Your weekly vendor check", at);
      out.push({ id: "procurement", ...base, scheduled: at, sent: at, card,
        why: "Monday's incident needed a re-sync, so this week's vendor check looks at whether the data pipeline plan could run over.",
        followUp: { q: "Will any vendor plan run over this month?", card: ask(ctx, d.person, "Will any vendor plan run over this month?", "overage", {}, at) } });
      continue;
    }
    if (d.person === "rep-rohan") {
      const at = `${day} ${d.at}`, card = callList(ctx, d.person, "Your call list for today", at);
      const e = id.byOrg.get(card.facts.top as string)!;
      const dec = raw.charges.filter((c) => c.customer === e.ids.stripe && c.status === "declined" && c.ts >= flag.ts && c.ts <= at);
      out.push({ id: "rep", ...base, scheduled: at, sent: at, card,
        why: `${e.name}'s renewal is ${daysBetween(day, e.renewal)} days out, and another payment failed at ${dec.at(-1)!.ts.slice(11)} today (${dec.length} since Thursday).`,
        followUp: { q: `What happened with ${e.name} since my last call?`, card: ask(ctx, d.person, `What happened with ${e.name} since my last call?`, "accountStatus", { org: e.org }, at) } });
    } else if (d.person === "mgr-india") {
      const at = `${day} ${d.at}`, card = regionSlip(ctx, d.person, "Your India renewals this morning", at, "IN");
      out.push({ id: "manager", ...base, scheduled: at, sent: at, card,
        why: `${card.facts.affected} renewals in your region share one new failure pattern since ${when(flag.ts)}.`,
        followUp: { q: "What's going on with Acme Corp?", card: ask(ctx, d.person, "What's going on with Acme Corp?", "accountStatus", { org: "org_1001" }, at) } });
    } else if (d.person === "cfo") {
      const due = `${day} ${d.at}`;
      // Hold the digest while a metric it reports is not ready; send once the incident is fixed and checked.
      const blocked = (d.needsReady ?? []).some((mId) => metricTrust(raw, mId, due, ctx.idMatch, ctx.tagCoverage).status === "not-ready");
      const fix = openAt(raw, due).find((l) => l.severity === "critical" && l.resolved);
      const sent = blocked && fix ? addMin(fix.resolved!, VERIFY_MIN) : due;
      const card = weeklyChanges(ctx, d.person, "Your Monday digest", sent);
      const heldMin = Math.round((Number(sent.slice(11, 13)) * 60 + Number(sent.slice(14, 16))) - (Number(due.slice(11, 13)) * 60 + Number(due.slice(14, 16))));
      out.push({ id: "cfo", ...base, scheduled: due, sent, card,
        held: blocked && fix ? { until: sent, why: `Revenue was stale at ${due.slice(11)}. The digest waited for the re-sync (done ${fix.resolved!.slice(11)}) and a check, rather than send a wrong number.` } : undefined,
        why: blocked ? `Your Monday digest, ${heldMin} minutes late on purpose: every number in it is verified.` : "Your Monday digest.",
        followUp: { q: "Can I send the revenue number to the board?", card: ask(ctx, d.person, "Can I send the revenue number to the board?", "metricTrust", { metric: "revenue" }, sent) } });
    } else if (d.person === "de" && d.rule) {
      const rule = d.rule;
      const lags = raw.log.filter((l) => l.kind === rule.kind);
      const dur = (l: (typeof lags)[number]) => (l.resolved ? (daysBetween(l.ts.slice(0, 10), l.resolved.slice(0, 10)) * 1440) + (Number(l.resolved.slice(11, 13)) * 60 + Number(l.resolved.slice(14, 16))) - (Number(l.ts.slice(11, 13)) * 60 + Number(l.ts.slice(14, 16))) : Infinity);
      const hit = lags.find((l) => l.ts.startsWith(day) && dur(l) > rule.afterMinutes)!;
      const quiet = lags.filter((l) => dur(l) <= rule.afterMinutes);
      const first = addMin(hit.ts, rule.afterMinutes), update = `${day} ${d.update}`;
      const card = dashboardWrong(ctx, d.person, "Alert: the CFO revenue dashboard is stale", update);
      out.push({ id: "de", ...base, scheduled: first, sent: update, card,
        alerts: [{ ts: first, text: `Replication lag on ${hit.object} passed ${rule.afterMinutes} minutes. It feeds the CFO revenue dashboard.` }, { ts: update, text: "Update before Finance opens the dashboard: root cause, blast radius and the smallest fix." }],
        why: `Lag on ${hit.object} passed ${rule.afterMinutes} minutes at ${first.slice(11)}, and ${hit.object} feeds the CFO revenue dashboard.`,
        quiet: quiet.length ? `${quiet.length === 1 ? "A" : quiet.length} shorter lag${quiet.length === 1 ? "" : "s"} (${quiet.map((l) => when(l.ts)).join(", ")}) caught up by ${quiet.length === 1 ? "itself" : "themselves"} and paged no one.` : undefined,
        followUp: { q: "Do I need a full re-sync?", card: ask(ctx, d.person, "Do I need a full re-sync?", "resync", { incident: hit.id }, update) } });
    }
  }
  return out;
}
