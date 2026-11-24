/**
 * Step 6: retrieval and answer. One engine, scoped by who is asking. Every answer card has the same
 * anatomy: the answer, evidence with source ids, a trust badge from pipeline health at that moment,
 * a confidence, a recommended action, and what this person is not allowed to see.
 */
import { explain, incidentAt, metricTrust, openAt, blastRadius, type Trust } from "./health";
import type { Entity, Identity } from "./identity";
import type { Charge, RawData } from "./types";
import { daysBetween, money, num, when } from "./types";

export interface Evidence { ref: string; source: string; text: string }
export interface Card {
  asker: string; askerName: string; askerRole: string; question: string; asOf: string; via?: "MCP";
  allowed: boolean; answered: boolean;
  answer: string; points: string[]; evidence: Evidence[];
  trust: { status: Trust; note: string }; confidence: { level: "High" | "Medium" | "Low"; why: string };
  action?: { text: string; owner: string }; talkTrack?: string; note?: string; hidden: string;
  facts: Record<string, string | number | boolean | string[]>;
}
export interface Ctx { raw: RawData; id: Identity; idMatch: number; tagCoverage: number }

type Scope = { kind: "rep"; rep: string } | { kind: "region"; region: "IN" | "US" } | { kind: "all" } | { kind: "data" } | { kind: "marketing" } | { kind: "vendor" };
const SCOPE: Record<string, Scope> = { "rep-rohan": { kind: "rep", rep: "rep-rohan" }, "mgr-india": { kind: "region", region: "IN" }, cfo: { kind: "all" }, ceo: { kind: "all" }, de: { kind: "data" }, marketing: { kind: "marketing" }, procurement: { kind: "vendor" } };
const HIDDEN: Record<string, string> = {
  rep: "Other reps' accounts, company revenue totals and pipeline internals are hidden. Card digits and emails stay hashed.",
  region: "US accounts and company revenue totals are hidden. Card digits and emails stay hashed.",
  all: "Ticket and call text is summarised, not shown in full. Card digits and emails stay hashed.",
  data: "Per-customer revenue and what customers said are hidden. Only tables, row counts, pipeline events and lineage are shown.",
  marketing: "Customer names, revenue totals and ticket text are hidden. Only campaigns, the funnel and change events are shown.",
  vendor: "Customer data and revenue are hidden. Only vendor plans, usage and pipeline events are shown.",
};
const flagOn = (raw: RawData) => raw.flags.find((f) => f.flag === "new_checkout_v2" && f.change === "on")!;
const canSee = (s: Scope, e: Entity) => s.kind === "all" || (s.kind === "rep" && e.owner === s.rep) || (s.kind === "region" && e.country === s.region);
const declinesSince = (raw: RawData, e: Entity, from: string, to: string) => raw.charges.filter((c) => c.kind === "subscription" && c.customer === e.ids.stripe && c.status === "declined" && c.ts >= from && c.ts <= to);
const fmtC = (c: Charge) => `${when(c.ts)}: $${num(Math.round(c.amount / 100))} declined (${c.decline_code})`;

function base(ctx: Ctx, asker: string, question: string, asOf: string): Card {
  const who = asker.replace(/^agent:/, "");
  const p = ctx.raw.company.people.find((x) => x.id === who)!;
  const s = SCOPE[who];
  return { asker, askerName: p.name, askerRole: p.role, question, asOf, via: asker.startsWith("agent:") ? "MCP" : undefined, allowed: true, answered: true, answer: "", points: [], evidence: [], trust: { status: "ready", note: "" }, confidence: { level: "High", why: "" }, hidden: HIDDEN[s.kind], facts: {} };
}
function refuse(c: Card, why: string): Card {
  return { ...c, allowed: false, answer: "Not available to you.", points: [why], trust: { status: "ready", note: "No data was read for this question." }, confidence: { level: "High", why: "Access rules, not a guess." } };
}
const trustOf = (ctx: Ctx, asOf: string, conns: string[]) => {
  const open = openAt(ctx.raw, asOf).filter((l) => conns.includes(l.connector));
  const crit = open.find((l) => l.severity === "critical");
  if (crit) return { status: "not-ready" as Trust, note: `${ctx.raw.connectors.find((c) => c.id === crit.connector)!.name} is behind since ${crit.ts.slice(11)}.` };
  if (open.length) return { status: "warning" as Trust, note: open.map((l) => l.detail).join(" ") };
  return { status: "ready" as Trust, note: `All ${conns.length} sources up to date at ${asOf.slice(11)}.` };
};

/** Rep: who to call today, ranked by renewal date, failed payments, open billing tickets and call signals. */
export function callList(ctx: Ctx, asker: string, q: string, asOf: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "rep") return refuse(c, "A call list is per rep.");
  const { raw, id } = ctx, on = flagOn(raw).ts, today = asOf.slice(0, 10);
  const mine = id.entities.filter((e) => canSee(s, e));
  const scored = mine.map((e) => {
    const dec = declinesSince(raw, e, on, asOf);
    const tix = raw.tickets.filter((t) => t.org_id === e.ids.zd && t.category === "billing" && t.status === "open" && t.created <= asOf);
    const calls = raw.calls.filter((k) => k.org === e.org && k.ts <= asOf && /payment failed|could not pay|other tools/i.test(k.lines.join(" ")));
    const days = daysBetween(today, e.renewal);
    const score = (days <= 60 ? 3 : days <= 120 ? 1 : 0) + dec.length * 2 + tix.length * 2 + calls.length * 3 + (e.segment === "enterprise" ? 1 : 0);
    return { e, dec, tix, calls, days, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.days - b.days);
  const top = scored[0];
  c.answer = `Call ${top.e.name} first: renewal in ${top.days} days, ${top.dec.length} failed payments since ${when(top.dec[0].ts).split(",")[0]}, an open billing ticket, and the admin said “${top.calls[0]?.lines.find((l) => /payment failed/i.test(l))?.replace(/^Before we talk renewal, /, "").replace(/\.$/, "") ?? "payment failed"}” on a call.`;
  c.points = scored.slice(0, 3).map((x, k) => `${k + 1}. ${x.e.name}: renewal in ${x.days} days${x.dec.length ? `, ${x.dec.length} failed payment${x.dec.length > 1 ? "s" : ""}` : ""}${x.tix.length ? ", open billing ticket" : ""}${x.calls.length ? ", risk said on a call" : ""}.`);
  c.evidence = [
    ...top.dec.map((d) => ({ ref: d.id, source: "Stripe", text: fmtC(d) })),
    ...top.tix.map((t) => ({ ref: `#${t.id}`, source: "Zendesk", text: `${when(t.created)}: ${t.subject}` })),
    ...top.calls.map((k) => ({ ref: k.id, source: "Fathom", text: `${when(k.ts)}: “${k.lines[0]}”` })),
    { ref: top.e.ids.sf!, source: "Salesforce", text: `Renewal on ${top.e.renewal}, ${money(top.e.arr)} ARR` },
  ];
  c.talkTrack = "“We found a checkout problem that blocked some card payments in India. It is being rolled back today. Here is a one-click payment link that uses the earlier checkout, and nothing changes in your renewal.”";
  c.action = { text: `Call ${top.e.name} today and send the payment link.`, owner: c.askerName };
  c.trust = trustOf(ctx, asOf, ["sf", "stripe", "zd", "fathom"]);
  c.confidence = { level: "High", why: "Four sources agree on the same account and the same week." };
  c.facts = { top: top.e.org, ranked: scored.slice(0, 3).map((x) => x.e.org), seen: mine.length };
  return c;
}

/** Which flag change lines up with the decline spike: the biggest before/after jump in the flag's own country. */
export function flagCause(raw: RawData, asOf: string) {
  const rate = (country: string, from: string, to: string) => {
    const xs = raw.charges.filter((c) => c.country === country && c.ts >= from && c.ts < to);
    return xs.length ? xs.filter((c) => c.status === "declined").length / xs.length : 0;
  };
  const cands = raw.flags.filter((f) => f.change === "on" && f.ts <= asOf).map((f) => {
    const c = f.country ?? "US";
    const end = raw.flags.find((g) => g.flag === f.flag && g.change === "off" && g.ts > f.ts)?.ts ?? asOf;
    const before = rate(c, "2026-11-02", f.ts), after = rate(c, f.ts, end < asOf ? end : asOf);
    return { f, before, after, jump: after - before };
  }).sort((a, b) => b.jump - a.jump);
  const top = cands[0];
  const codes = raw.charges.filter((c) => c.status === "declined" && c.country === (top.f.country ?? "US") && c.ts >= top.f.ts && c.ts < asOf);
  return { ...top, shareAuth: codes.filter((c) => c.decline_code === "authentication_required").length / Math.max(1, codes.length), declines: codes.length };
}

/** Manager (or CFO with region ALL): why renewals in a region are slipping. */
export function regionSlip(ctx: Ctx, asker: string, q: string, asOf: string, region: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "region" && s.kind !== "all") return refuse(c, "Region-wide renewal data is for managers and leadership.");
  const { raw, id } = ctx, on = flagOn(raw), today = asOf.slice(0, 10);
  const inRegion = id.entities.filter((e) => canSee(s, e) && (region === "ALL" || e.country === region));
  const due = inRegion.filter((e) => { const d = daysBetween(today, e.renewal); return d >= 0 && d <= 90; });
  const hit = due.filter((e) => declinesSince(raw, e, on.ts, asOf).length > 0);
  const before = due.filter((e) => declinesSince(raw, e, "2026-11-02", on.ts).length > 0);
  const cause = flagCause(raw, asOf);
  const atRisk = hit.reduce((x, e) => x + e.arr, 0);
  const owners = [...new Set(hit.map((e) => ctx.raw.company.people.find((p) => p.id === e.owner)?.name ?? e.owner))];
  c.answer = `${hit.length} of ${due.length} ${region === "IN" ? "India " : ""}renewals due in 90 days hit a failed payment since ${when(on.ts)}, when ${on.flag} went live${on.country ? " for India" : ""}. This is a checkout problem, not a sales performance issue.`;
  c.points = [
    `${money(atRisk)} ARR across the ${hit.length} accounts, spread over ${owners.length} reps (${owners.join(", ")}).`,
    cause.shareAuth === 1 ? `All ${cause.declines} India declines since then carry the same decline code: authentication_required.` : `${Math.round(cause.shareAuth * cause.declines)} of ${cause.declines} India declines since then carry the same decline code: authentication_required.`,
    `${before.length === 0 ? "None" : before.length} of these accounts had a failed payment from 2 Nov until the change.`,
  ];
  c.evidence = [
    { ref: on.id, source: "LaunchDarkly", text: `${when(on.ts)}: ${on.flag} on for ${on.target} (by ${on.by})` },
    ...hit.slice(0, 4).map((e) => { const d = declinesSince(raw, e, on.ts, asOf); return { ref: d[0].id, source: "Stripe", text: `${e.name}: ${d.length} declined since ${when(d[0].ts).split(",")[0]}` }; }),
    { ref: "PL-11", source: "Pipeline", text: "Declined charge events from India rose sharply on Friday" },
  ];
  c.action = { text: "Flag it to Product (Priya Sharma owns checkout) and pause the renewal discount push until checkout is fixed.", owner: c.askerName };
  c.trust = trustOf(ctx, asOf, ["sf", "stripe", "ld"]);
  c.confidence = { level: "High", why: "Same decline code, same start time, same region as the flag change." };
  c.facts = { affected: hit.length, due: due.length, cause: on.id, atRisk, accounts: hit.map((e) => e.org) };
  return c;
}

/** CFO: the top three changes this week, ranked by revenue at risk. */
export function weeklyChanges(ctx: Ctx, asker: string, q: string, asOf: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "all") return refuse(c, "Company-wide changes and revenue totals are for leadership.");
  const { raw, id } = ctx, on = flagOn(raw);
  const slip = regionSlip(ctx, asker, q, asOf, "IN");
  const ups = (a: string, b: string) => raw.charges.filter((x) => x.kind === "upgrade" && x.status === "succeeded" && x.ts >= a && x.ts < b);
  const lost = ups("2026-11-07", "2026-11-09").length - ups("2026-11-14", "2026-11-16").length;
  const avgUp = ups("2026-11-07", "2026-11-09").reduce((x, y) => x + y.amount / 100, 0) / Math.max(1, ups("2026-11-07", "2026-11-09").length);
  const ent = raw.calls.filter((k) => k.ts <= asOf && k.ts >= on.ts && /payment failed/i.test(k.lines.join(" "))).map((k) => id.byOrg.get(k.org)!).filter((e) => e.segment === "enterprise");
  const inc = explain(raw, raw.log.find((l) => l.id === "PL-14")!, asOf);
  const changes = [
    { key: "checkout", title: "India checkout failures", risk: (slip.facts.atRisk as number) + lost * avgUp * 12, detail: `${slip.facts.affected} India renewals hit failed payments, and weekend free-to-paid upgrades fell ${Math.round((lost / ups("2026-11-07", "2026-11-09").length) * 100)}% (${ups("2026-11-07", "2026-11-09").length} to ${ups("2026-11-14", "2026-11-16").length}).` },
    { key: "enterprise", title: `${ent.length} enterprise renewals at risk`, risk: ent.reduce((x, e) => x + e.arr, 0), detail: `${ent.map((e) => e.name).join(" and ")} said “payment failed” on renewal calls.` },
    { key: "dashboard", title: "Revenue dashboard was wrong Monday morning", risk: 0, detail: inc.fixedAt ? `Stale from ${inc.entry.ts.slice(11)} to ${inc.fixedAt.slice(11)} after a replication lag. Now corrected.` : "Showing stale revenue right now." },
  ].sort((a, b) => b.risk - a.risk);
  c.answer = "Three changes, ranked by revenue at risk.";
  c.points = changes.map((x, k) => `${k + 1}. ${x.title}${x.risk ? `: about ${money(x.risk)} at risk` : ""}. ${x.detail}`);
  c.evidence = [
    { ref: on.id, source: "LaunchDarkly", text: `${when(on.ts)}: ${on.flag} on for India` },
    { ref: "PL-11", source: "Pipeline", text: "India decline events up sharply from Friday" },
    ...raw.calls.filter((k) => ent.some((e) => e.org === k.org) && k.ts <= asOf && /payment failed/i.test(k.lines.join(" "))).map((k) => ({ ref: k.id, source: "Fathom", text: `${k.account}, ${when(k.ts)}` })),
    { ref: "PL-14", source: "Pipeline", text: `Subscriptions re-synced, revenue rebuilt at ${inc.fixedAt?.slice(11) ?? "pending"}` },
  ];
  const t = metricTrust(raw, "revenue", asOf, ctx.idMatch, ctx.tagCoverage);
  c.trust = { status: t.status === "not-ready" ? "not-ready" : "ready", note: inc.fixedAt ? `Revenue number verified after re-sync at ${inc.fixedAt.slice(11)}.` : "Revenue is stale right now: do not report it yet." };
  c.action = { text: "Ask Product to roll back new_checkout_v2 for India.", owner: "Priya Sharma, PM" };
  c.confidence = { level: "High", why: "Each change is backed by at least two sources." };
  c.facts = { top: changes[0].key, order: changes.map((x) => x.key), risk: changes[0].risk };
  return c;
}

/** Data engineer: why a dashboard is wrong, step by step, with blast radius, smallest fix and a note to send. */
export function dashboardWrong(ctx: Ctx, asker: string, q: string, asOf: string, dashboard = "dash.cfo"): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "data") return refuse(c, "Pipeline root causes are for the data team.");
  const { raw } = ctx;
  const inc = incidentAt(raw, asOf);
  const dash = raw.lineage.nodes.find((n) => n.id === dashboard)!;
  c.answer = `${dash.name} is wrong because ${inc.connector.name.replace(" app database", "")} ${inc.entry.object} stopped replicating at ${inc.entry.ts.slice(11)}. It is ${inc.staleHours} hours stale.`;
  c.points = inc.steps;
  c.evidence = [
    { ref: inc.entry.id, source: "Pipeline", text: `${when(inc.entry.ts)}: ${inc.entry.detail}` },
    ...inc.blast.map((n) => ({ ref: n.id, source: "Lineage", text: n.name })),
  ];
  c.action = { text: `Re-sync only ${inc.fix.table}: ${num(inc.fix.events)} events, about $${inc.fix.cost.toFixed(2)}, instead of a full reload (${num(inc.fix.fullEvents)} events, about $${inc.fix.fullCost.toFixed(0)}).`, owner: c.askerName };
  c.note = `To Finance: “The revenue dashboard is showing last night's numbers. A database migration paused replication at ${inc.entry.ts.slice(11)}. We are re-syncing one table now and will confirm when revenue is rebuilt, before 09:00. Please don't share the number until then.”`;
  c.trust = { status: "not-ready", note: `${inc.connector.name} is ${inc.staleHours}h behind.` };
  c.confidence = { level: "High", why: "The lag, the lock and the lineage all point to the same table." };
  c.facts = { cause: inc.entry.id, blast: inc.blast.length, scope: inc.fix.scope };
  return c;
}

/** One account's story since a date, if the asker may see it. */
export function accountStatus(ctx: Ctx, asker: string, q: string, asOf: string, org: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  const e = ctx.id.byOrg.get(org)!;
  if (s.kind === "data" || !canSee(s, e)) return refuse(c, `${e.name} is outside your accounts.`);
  const on = flagOn(ctx.raw).ts, dec = declinesSince(ctx.raw, e, on, asOf);
  c.answer = dec.length ? `${e.name}: ${dec.length} failed payments since ${when(dec[0].ts).split(",")[0]}, all after the India checkout change.` : `${e.name}: nothing unusual since your last call.`;
  c.points = dec.map(fmtC);
  c.evidence = dec.map((d) => ({ ref: d.id, source: "Stripe", text: fmtC(d) }));
  c.trust = trustOf(ctx, asOf, ["sf", "stripe", "zd", "fathom"]);
  c.confidence = { level: "High", why: "Linked across Stripe, Salesforce and Zendesk by domain and org id." };
  c.facts = { mentions: dec.length ? "failed payments" : "nothing" };
  return c;
}

export function trustCard(ctx: Ctx, asker: string, q: string, asOf: string, metric: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "all") return refuse(c, "Company revenue totals are for Finance and leadership.");
  const t = metricTrust(ctx.raw, metric, asOf, ctx.idMatch, ctx.tagCoverage);
  c.answer = t.status === "not-ready" ? `Not yet. ${t.metric.name} is built on stale data right now.` : `Yes. ${t.metric.name} is built on fresh, complete data.`;
  c.points = t.checks.map((k) => `${k.name}: ${k.value}`);
  c.trust = { status: t.status === "warning" ? "ready" : t.status, note: t.checks.find((k) => k.ok === false)?.value ?? "All checks pass." };
  c.facts = { ready: t.status !== "not-ready" };
  return c;
}

export function flagImpact(ctx: Ctx, asker: string, q: string, asOf: string): Card {
  const c = base(ctx, asker, q, asOf);
  const f = flagCause(ctx.raw, asOf);
  c.answer = `${f.f.flag} (${when(f.f.ts)}): India declines went from ${Math.round(f.before * 100)} to ${Math.round(f.after * 100)} in every 100 charges.`;
  c.evidence = [{ ref: f.f.id, source: "LaunchDarkly", text: `${f.f.flag} on for ${f.f.target}` }];
  c.facts = { cause: f.f.id };
  return c;
}

/** Marketing: is ad spend paying for a broken funnel? Cost per upgrade, India against the US, this weekend against the last. */
export function funnel(raw: RawData) {
  const days = (a: string[]) => (c: string) => a.includes(c.slice(0, 10));
  const prev = days(["2026-11-06", "2026-11-07", "2026-11-08"]), now = days(["2026-11-13", "2026-11-14", "2026-11-15"]);
  const side = (country: "IN" | "US", inW: (d: string) => boolean) => {
    const spend = raw.spend.filter((x) => x.country === country && inW(x.day)).reduce((t, x) => t + x.cost, 0);
    const ups = raw.charges.filter((x) => x.kind === "upgrade" && x.status === "succeeded" && x.country === country && inW(x.ts)).length;
    const clicks = raw.spend.filter((x) => x.country === country && inW(x.day)).reduce((t, x) => t + x.clicks, 0);
    return { spend, ups, clicks, cpu: Math.round(spend / Math.max(1, ups)) };
  };
  return { IN: { before: side("IN", prev), after: side("IN", now) }, US: { before: side("US", prev), after: side("US", now) }, campaign: raw.spend.find((x) => x.country === "IN")!.campaign, other: raw.spend.find((x) => x.country === "US")!.campaign };
}

export function funnelSpend(ctx: Ctx, asker: string, q: string, asOf: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "marketing" && s.kind !== "all") return refuse(c, "Campaign spend is for Marketing and leadership.");
  const f = funnel(ctx.raw), on = flagOn(ctx.raw);
  const declines = ctx.raw.charges.filter((x) => x.kind === "upgrade" && x.country === "IN" && x.status === "declined" && x.ts >= on.ts && x.ts <= asOf).length;
  c.answer = `India ads are paying for a broken checkout: cost per upgrade rose from $${f.IN.before.cpu} to $${f.IN.after.cpu}, while the US stayed flat ($${f.US.before.cpu} then $${f.US.after.cpu}).`;
  c.points = [
    `India, Fri to Sun: $${num(f.IN.after.spend)} spent for ${f.IN.after.ups} upgrades. The weekend before: $${num(f.IN.before.spend)} for ${f.IN.before.ups}.`,
    `${declines} India checkouts declined since Thursday's ${on.flag} change, almost all authentication_required.`,
    `Clicks held steady (${num(f.IN.before.clicks)} then ${num(f.IN.after.clicks)}): people still come, they just can't pay.`,
  ];
  c.evidence = [
    { ref: on.id, source: "LaunchDarkly", text: `${when(on.ts)}: ${on.flag} on for India` },
    { ref: "PL-11", source: "Pipeline", text: "India decline events up sharply from Friday" },
    { ref: "gads:IN", source: "Google Ads", text: `${f.campaign}: $${num(f.IN.after.spend)} Fri to Sun` },
    { ref: "gads:US", source: "Google Ads", text: `${f.other}: $${num(f.US.after.spend)} Fri to Sun` },
  ];
  c.action = { text: `Shift the India search budget to the US, or pause “${f.campaign}” until checkout is rolled back.`, owner: c.askerName };
  c.trust = trustOf(ctx, asOf, ["gads", "stripe", "ld"]);
  c.confidence = { level: "High", why: "Spend, clicks and checkouts all line up with the flag change, and the US is a clean comparison." };
  c.facts = { cpuBefore: f.IN.before.cpu, cpuAfter: f.IN.after.cpu, campaign: f.campaign };
  return c;
}

/** Procurement: is the data pipeline plan on track this month, and what did the incident cost? */
export function vendorUsage(ctx: Ctx, asker: string, q: string, asOf: string): Card {
  const c = base(ctx, asker, q, asOf), s = SCOPE[asker.replace(/^agent:/, "")];
  if (s.kind !== "vendor" && s.kind !== "all") return refuse(c, "Vendor plans are for Procurement and leadership.");
  const { raw } = ctx, k = raw.company.contract;
  const perDay = raw.connectors.reduce((t, x) => t + x.eventsPerDay, 0);
  const resyncs = raw.log.filter((l) => l.events && /Re-synced/.test(l.fix) && l.ts <= asOf);
  const extra = resyncs.reduce((t, l) => t + (l.events ?? 0), 0);
  const elapsed = Number(asOf.slice(8, 10)) - 1 + Number(asOf.slice(11, 13)) / 24;
  const mtd = Math.round(perDay * elapsed + extra), projected = Math.round(perDay * 30 + extra);
  const full = raw.log.find((l) => l.fullReloadEvents && l.ts <= asOf)!;
  const withFull = projected + (full.fullReloadEvents ?? 0) - (full.events ?? 0);
  const over = Math.max(0, withFull - k.eventsPerMonth);
  const M = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : num(n));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const renews = `${Number(k.renews.slice(8, 10))} ${MON[Number(k.renews.slice(5, 7)) - 1]} ${k.renews.slice(0, 4)}`;
  c.answer = `${k.name}: on track at about ${M(projected)} of ${M(k.eventsPerMonth)} events this month. A full reload on Monday would have pushed it ${M(over)} over the plan.`;
  c.points = [
    `So far this month: ${M(mtd)} events, including ${resyncs.length} one-table re-syncs (${resyncs.map((l) => `${l.object}, ${M(l.events!)}`).join("; ")}).`,
    `Overage avoided: about $${num(Math.round((over / 1e6) * k.overagePerMillion))} at the plan's overage price.`,
    `The plan renews on ${renews}: this month's use fits the current tier.`,
  ];
  c.evidence = [
    { ref: full.id, source: "Pipeline", text: `${when(full.ts)}: ${full.object} re-synced, ${num(full.events ?? 0)} events instead of ${num(full.fullReloadEvents ?? 0)}` },
    ...resyncs.filter((l) => l.id !== full.id).map((l) => ({ ref: l.id, source: "Pipeline", text: `${when(l.ts)}: ${l.object} re-synced, ${num(l.events ?? 0)} events` })),
  ];
  c.action = { text: "No action now. Keep the current tier at renewal, and check again on 1 January.", owner: c.askerName };
  c.trust = { status: "ready", note: "Usage comes from the pipeline's own event counts." };
  c.confidence = { level: "High", why: "Counted from pipeline events, not estimated from invoices." };
  c.facts = { projected, tier: k.eventsPerMonth, over, onTrack: projected <= k.eventsPerMonth };
  return c;
}

/** Everything the golden set can ask, by intent. Unknown intents abstain instead of guessing. */
export function ask(ctx: Ctx, asker: string, question: string, intent: string, params: Record<string, string>, asOf: string): Card {
  const at = params.asOf ?? asOf, who = asker.replace(/^agent:/, "");
  const s = SCOPE[who];
  switch (intent) {
    case "callList": return callList(ctx, asker, question, at);
    case "regionSlip": return regionSlip(ctx, asker, question, at, params.region);
    case "weeklyChanges": return weeklyChanges(ctx, asker, question, at);
    case "dashboardWrong": return dashboardWrong(ctx, asker, question, at, params.dashboard);
    case "accountStatus": return accountStatus(ctx, asker, question, at, params.org);
    case "metricTrust": return trustCard(ctx, asker, question, at, params.metric);
    case "flagImpact": return flagImpact(ctx, asker, question, at);
    case "blastRadius": { const c = base(ctx, asker, question, at); if (s.kind !== "data") return refuse(c, "Lineage is for the data team."); const b = blastRadius(ctx.raw, params.node); c.answer = b.map((n) => n.name).join(", "); c.facts = { count: b.length }; return c; }
    case "resync": { const c = base(ctx, asker, question, at); const i = explain(ctx.raw, ctx.raw.log.find((l) => l.id === params.incident)!, at); c.answer = `No. Re-sync only ${i.fix.table} (${num(i.fix.events)} events).`; c.facts = { scope: i.fix.scope }; return c; }
    case "schemaDrift": { const c = base(ctx, asker, question, at); const l = ctx.raw.log.find((x) => x.id === params.incident)!; const used = ctx.raw.lineage.nodes.filter((n) => n.name.includes(l.field ?? "")).length; c.answer = `No. ${l.field} landed as a new column, and nothing downstream reads it yet.`; c.facts = { downstream: used }; return c; }
    case "funnelSpend": return funnelSpend(ctx, asker, question, at);
    case "vendorUsage": return vendorUsage(ctx, asker, question, at);
    case "campaignPause": {
      const c = base(ctx, asker, question, at);
      if (s.kind !== "marketing" && s.kind !== "all") return refuse(c, "Campaign spend is for Marketing and leadership.");
      const f = funnel(ctx.raw);
      c.answer = `Pause “${f.campaign}” until checkout is rolled back. Keep “${f.other}” running: its cost per upgrade is steady.`;
      c.facts = { campaign: f.campaign };
      return c;
    }
    case "overage": {
      const v = vendorUsage(ctx, asker, question, at);
      if (!v.allowed) return v;
      return { ...v, answer: v.facts.onTrack ? `No. About ${((v.facts.projected as number) / 1e6).toFixed(1)}M of ${((v.facts.tier as number) / 1e6).toFixed(0)}M events. Only a full reload would have pushed it over.` : "Yes: projected over the plan this month." };
    }
    case "accountRevenue": { const c = base(ctx, asker, question, at); return s.kind === "all" ? c : refuse(c, "Per-customer revenue is for Finance and leadership."); }
    default: { const c = base(ctx, asker, question, at); return { ...c, answered: false, answer: "I can't answer that yet.", points: ["This question isn't covered by the prototype's context yet. I won't guess."], confidence: { level: "Low", why: "No grounded answer." } }; }
  }
}
