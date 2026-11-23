/**
 * Everything the /hevo-demo screens show, worked out once from Kitebase's synthetic files at build
 * time. Plain data only (no Maps), so it can be handed to the client as props.
 */
import { ask, callList, dashboardWrong, regionSlip, weeklyChanges, type Ctx } from "./answer";
import { discover } from "./discover";
import { connectorStatus, incidentAt, metricTrust, roleReadiness } from "./health";
import { resolveIdentities } from "./identity";
import { learning } from "./learn";
import { deliveries } from "./proactive";
import { review } from "./review";
import { tagging } from "./tags";
import { changeEventCount, timelineFor } from "./timeline";
import type { RawData } from "./types";

export const WEEK = { from: "2026-11-12", to: "2026-11-17" };
export const ACME = "org_1001";
export const SOURCES_AT = "2026-11-15 20:00";

export function buildModel(raw: RawData) {
  const { asOf } = raw.company;
  const id = resolveIdentities(raw);
  const tg = tagging(raw, id, WEEK.from, WEEK.to);
  const ctx: Ctx = { raw, id, idMatch: id.linked / id.total, tagCoverage: tg.coverage };
  const d = discover(raw);
  const acme = id.byOrg.get(ACME)!;
  const ups = (a: string, b: string) => raw.charges.filter((x) => x.kind === "upgrade" && x.status === "succeeded" && x.ts >= a && x.ts < b).length;
  const upBefore = ups("2026-11-07", "2026-11-09"), upAfter = ups("2026-11-14", "2026-11-16");
  const bill = (a: string, b: string) => raw.tickets.filter((t) => t.category === "billing" && t.created >= a && t.created < b).length;
  const inc = incidentAt(raw, asOf.health);

  const pick = (ref: string) => tg.items.find((x) => x.ref === ref)!;
  const acmeTicket = raw.tickets.find((t) => t.org_id === acme.ids.zd && t.category === "billing")!;
  const repQ = raw.roles.find((r) => r.person === "rep-rohan")!.questions[0];
  const vocab = [...tg.vocab].map(([tag, roles]) => ({ tag, roles }));

  const mcp = ask(ctx, "agent:rep-rohan", "Who should I call today?", "callList", {}, asOf.answers);

  return {
    company: { name: raw.company.name, about: raw.company.about, destination: raw.company.destination, models: raw.company.dbtModels, people: raw.company.people, costNote: raw.company.costNote },
    asOf,
    story: {
      upBefore, upAfter, upDrop: Math.round(((upBefore - upAfter) / upBefore) * 100),
      billBefore: bill("2026-11-06", "2026-11-09"), billAfter: bill("2026-11-13", "2026-11-16"),
      declinesIndia: raw.charges.filter((c) => c.country === "IN" && c.status === "declined" && c.ts >= "2026-11-13" && c.ts < "2026-11-16").length,
      staleHours: inc.staleHours,
    },
    discovery: { roles: d.roles.map(({ questions, ...r }) => ({ ...r, questions: questions.map((q) => q.q) })), bank: d.bank, top: d.top.map((q) => q.id), decisionMap: d.decisionMap, gaps: d.gaps, total: d.total },
    // Step 2 shows a normal Sunday evening; Monday's incident belongs to Step 5.
    sources: { asOf: SOURCES_AT, connectors: connectorStatus(raw, SOURCES_AT), events: raw.connectors.reduce((s, c) => s + c.eventsPerDay, 0) },
    structure: {
      layers: {
        entities: [["Accounts", raw.orgs.length], ["Users", raw.users.length], ["Subscriptions", raw.subscriptions.length], ["Invoices", raw.invoices.length], ["Deals", raw.opps.length], ["Tickets", raw.tickets.length], ["Campaigns", new Set(raw.spend.map((s) => s.campaign)).size]] as [string, number][],
        events: changeEventCount(raw, "2026-11-02", "2026-11-18"),
        lineage: raw.lineage.nodes.length,
        knowledge: raw.calls.length + raw.tickets.length + raw.glossary.length,
        people: raw.company.people.length, roles: raw.roles.length,
      },
      acme: { ...acme },
      identity: { linked: id.linked, suggested: id.suggested, total: id.total, viaFallback: id.viaFallback, examples: id.entities.filter((e) => e.how.sf !== "domain" || e.how.zd !== "domain").slice(0, 3).map((e) => ({ name: e.name, how: e.how })) },
      timeline: timelineFor(raw, id, ACME, "2026-11-12", asOf.answers),
    },
    tagging: {
      vocab, coverage: tg.coverage, pii: tg.piiHashed, correction: tg.correction,
      question: { q: repQ.q, tags: repQ.tags, role: "Sales Rep" },
      examples: [pick(`#${acmeTicket.id}`), pick("CALL-14"), pick("fe-3")],
      flagged: pick("CALL-15"),
      total: tg.items.length,
    },
    health: {
      asOf: asOf.health,
      trust: ["revenue", "pipeline", "upgrades", "churn"].map((mId) => metricTrust(raw, mId, asOf.health, ctx.idMatch, tg.coverage)),
      incident: inc,
      readiness: roleReadiness(raw, asOf.health),
    },
    answers: {
      rep: callList(ctx, "rep-rohan", "Who should I call today?", asOf.answers),
      manager: regionSlip(ctx, "mgr-india", "Why is my India renewal pipeline slipping this week?", asOf.answers, "IN"),
      cfo: weeklyChanges(ctx, "cfo", "What changed this week that I should worry about?", asOf.answers),
      de: dashboardWrong(ctx, "de", "Why is the CFO's revenue dashboard wrong?", asOf.health),
      mcp,
      mcpCall: { tool: "context.ask", arguments: { question: "Who should I call today?", on_behalf_of: "rohan.mehta", as_of: asOf.answers } },
      mcpSubscribe: { tool: "context.subscribe", arguments: { on_behalf_of: "rohan.mehta", topics: ["renewal", "payment_failure", "risk_signal"], deliver: "webhook" } },
    },
    // Step 6: what the context layer sent on Monday, unasked.
    proactive: deliveries(ctx),
    learning: learning(raw, tg),
    review: (() => { const r = review(ctx, asOf.answers); return { pass: r.pass, fail: r.fail, byAsker: r.byAsker, results: r.results.map((x) => ({ id: x.id, asker: x.asker, question: x.question, pass: x.pass, checks: x.checks, answer: x.card.answer, allowed: x.card.allowed, answered: x.card.answered })) }; })(),
  };
}
export type Model = ReturnType<typeof buildModel>;
