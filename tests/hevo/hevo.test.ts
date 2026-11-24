import { describe, expect, it } from "vitest";
import { ask, flagCause, type Ctx } from "@/lib/demos/hevo/answer";
import { discover } from "@/lib/demos/hevo/discover";
import { blastRadius, connectorStatus, incidentAt, metricTrust, roleReadiness } from "@/lib/demos/hevo/health";
import { resolveIdentities } from "@/lib/demos/hevo/identity";
import { loadKitebase, parseCalls } from "@/lib/demos/hevo/load";
import { buildModel } from "@/lib/demos/hevo/model";
import { deliveries } from "@/lib/demos/hevo/proactive";
import { review } from "@/lib/demos/hevo/review";
import { H_STEPS, STEP_SCENES, beats, scenesOf } from "@/lib/demos/hevo/script";
import { extract, hashPII, maskText, tagging } from "@/lib/demos/hevo/tags";

const raw = loadKitebase();
const m = buildModel(raw);
const id = resolveIdentities(raw);
const ctx: Ctx = { raw, id, idMatch: id.linked / id.total, tagCoverage: m.tagging.coverage };
const AT = raw.company.asOf;

describe("the seeded week (synthetic data)", () => {
  it("has about 200 accounts, 2,000 users, 60 deals and 150 tickets", () => {
    expect(raw.orgs).toHaveLength(200);
    expect(raw.users).toHaveLength(2000);
    expect(raw.opps.length).toBeGreaterThanOrEqual(55);
    expect(raw.tickets.length).toBeGreaterThan(120);
    expect(raw.calls).toHaveLength(20);
    expect(raw.flags).toHaveLength(5);
  });
  it("plants the storyline: India declines jump from Friday, billing tickets double, weekend upgrades drop about 12%", () => {
    const declines = (d: string) => raw.charges.filter((c) => c.country === "IN" && c.status === "declined" && c.ts.startsWith(d)).length;
    expect(declines("2026-11-13")).toBeGreaterThanOrEqual(5 * Math.max(1, declines("2026-11-10")));
    expect(m.story.billAfter).toBe(2 * m.story.billBefore);
    expect(m.story.upDrop).toBe(12);
  });
  it("keeps subscriptions stale for 6 hours on Monday, and HubSpot drifts with renewal_risk", () => {
    expect(incidentAt(raw, AT.health).staleHours).toBe(6);
    expect(raw.hubspot.snapshots.at(-1)!.properties).toContain("renewal_risk");
    expect(connectorStatus(raw, AT.health).find((c) => c.id === "hs")!.drift).toEqual(["renewal_risk"]);
  });
  it("parses the call transcripts", () => {
    const c = parseCalls("## CALL-99 | 2026-11-14 10:30 | Acme Corp (org_1001) | renewal | Rohan Mehta\n- Customer: Hello.\n");
    expect(c[0]).toMatchObject({ id: "CALL-99", org: "org_1001", account: "Acme Corp", speaker: "Rohan Mehta", lines: ["Hello."] });
  });
});

describe("Step 1: discovery", () => {
  const d = discover(raw);
  it("has 12 roles and 43 questions, and a top 10 that spans several roles", () => {
    expect(d.roles).toHaveLength(12);
    expect(d.total).toBe(43);
    expect(new Set(d.top.map((q) => q.role)).size).toBeGreaterThanOrEqual(6);
  });
  it("finds the gaps: no owner for payment failures, two ARR definitions, a missing status page", () => {
    expect(d.gaps.map((g) => g.id)).toEqual(["owner-payment_failures", "def-ARR", "src-support-q2"]);
  });
});

describe("Step 3: identity and structure", () => {
  it("links Acme across Stripe, Salesforce, Postgres and Zendesk", () => {
    const a = id.byOrg.get("org_1001")!;
    expect(a.name).toBe("Acme Corp");
    expect(a.ids.stripe).toMatch(/^cus_/);
    expect(a.ids.sf).toMatch(/^001/);
    expect(a.ids.zd).toBeTypeOf("number");
    expect(a.how).toEqual({ stripe: "org_id", sf: "domain", zd: "domain" });
  });
  it("falls back to the email domain for stale Stripe org ids, and only suggests name matches", () => {
    expect(id.viaFallback).toBeGreaterThan(0);
    expect(id.linked + id.suggested).toBe(200);
    expect(id.entities.filter((e) => e.how.sf === "name (suggested)" || e.how.zd === "name (suggested)")).toHaveLength(id.suggested);
  });
});

describe("Step 4: tags", () => {
  it("hashes emails and card digits", () => {
    expect(maskText("mail ops@acme.in, card ending 4417")).not.toMatch(/ops@acme|4417/);
    expect(hashPII("a")).toBe(hashPII("a"));
  });
  it("tags Acme's ticket as billing and payment failure in India", () => {
    const t = m.tagging.examples[0];
    expect(t.tags.map((x) => x.tag)).toEqual(expect.arrayContaining(["billing", "payment_failure", "region"]));
    expect(t.text).not.toContain("4417");
  });
  it("the Rep's correction removes the false competitor mention, and only that one", () => {
    const tg = tagging(raw, id, "2026-11-12", "2026-11-17");
    expect(tg.correction.before).toContain("CALL-15");
    expect(tg.correction.after).not.toContain("CALL-15");
    const all = extract(raw, id, "2026-11-01", "2026-11-18", true).filter((x) => x.tags.some((t) => t.tag === "competitor_mention")).map((x) => x.ref);
    expect(all).toEqual(["CALL-02", "CALL-06", "CALL-10"]);
  });
});

describe("Step 5: health and readiness", () => {
  it("marks revenue not ready at 08:00 and ready again at 09:00", () => {
    expect(metricTrust(raw, "revenue", AT.health, ctx.idMatch, ctx.tagCoverage).status).toBe("not-ready");
    expect(metricTrust(raw, "revenue", AT.answers, ctx.idMatch, ctx.tagCoverage).status).not.toBe("not-ready");
  });
  it("blast radius: 2 dbt models, the CFO dashboard and the HubSpot sync", () => {
    expect(blastRadius(raw, "pg.subscriptions").map((n) => n.id).sort()).toEqual(["dash.cfo", "dim_account", "fct_revenue", "sync.hubspot"]);
  });
  it("the smallest fix re-syncs one table, far cheaper than a full reload", () => {
    const f = incidentAt(raw, AT.health).fix;
    expect(f).toMatchObject({ scope: "table", table: "subscriptions", events: 1104220 });
    expect(f.fullCost / f.cost).toBeGreaterThan(40);
  });
  it("readiness: Rep ready, CFO not ready, Growth with a warning", () => {
    const r = new Map(roleReadiness(raw, AT.health).map((x) => [x.role, x.status]));
    expect([r.get("Sales Rep"), r.get("CFO"), r.get("Head of Growth")]).toEqual(["ready", "not-ready", "warning"]);
  });
});

describe("Step 6: answers", () => {
  it("Rep: Acme first, only his own accounts", () => {
    const c = m.answers.rep;
    expect(c.facts.top).toBe("org_1001");
    expect(c.answer).toMatch(/Acme Corp.*45 days.*3 failed payments/);
    const owners = new Set((c.facts.ranked as string[]).map((o) => id.byOrg.get(o)!.owner));
    expect([...owners]).toEqual(["rep-rohan"]);
  });
  it("Manager: 7 India renewals, all after the Thursday checkout flag", () => {
    expect(m.answers.manager.facts).toMatchObject({ affected: 7, cause: "fe-3" });
    expect(flagCause(raw, AT.answers).f.id).toBe("fe-3");
  });
  it("CFO: top 3 ranked by revenue at risk, revenue verified after the re-sync", () => {
    expect(m.answers.cfo.facts.order).toEqual(["checkout", "enterprise", "dashboard"]);
    expect(m.answers.cfo.trust.note).toContain("08:40");
  });
  it("Data Engineer: root cause PL-14, blast radius 4, one-table fix", () => {
    expect(m.answers.de.facts).toMatchObject({ cause: "PL-14", blast: 4, scope: "table" });
  });
  it("the same question through MCP gets the same answer", () => {
    expect(m.answers.mcp.answer).toBe(m.answers.rep.answer);
    expect(m.answers.mcp.via).toBe("MCP");
  });
  it("refuses what a role may not see", () => {
    expect(ask(ctx, "rep-rohan", "q", "accountStatus", { org: "org_1002" }, AT.answers).allowed).toBe(false);
    expect(ask(ctx, "de", "q", "accountRevenue", {}, AT.answers).allowed).toBe(false);
  });
});

describe("Step 6: proactive intelligence", () => {
  const p = Object.fromEntries(deliveries(ctx).map((x) => [x.id, x]));
  it("is called Proactive intelligence everywhere, and speaks as Nex", () => {
    const s6 = H_STEPS.find((s) => s.n === 6)!;
    expect([s6.title, s6.short]).toEqual(["Proactive intelligence", "Proactive intelligence"]);
    const caps = scenesOf(6, m).map((x) => x.caption).join(" ");
    expect(caps).toContain("Nex");
    expect(caps).not.toMatch(/nobody/i);
  });
  it("sends each person a message on their own channel and time, from delivery.json", () => {
    expect(Object.keys(p).sort()).toEqual(["cfo", "de", "manager", "marketing", "procurement", "rep"]);
    expect([p.rep.channel, p.rep.sent]).toEqual(["Slack message", "2026-11-16 09:00"]);
    expect(p.rep.card.facts.top).toBe("org_1001");
    expect(p.rep.why).toMatch(/Acme Corp's renewal is 45 days out, and another payment failed at 07:00 today \(3 since Thursday\)/);
    expect(p.manager.card.facts.affected).toBe(7);
  });
  it("holds the CFO's digest from 08:00 until revenue is verified at 08:45", () => {
    expect([p.cfo.scheduled, p.cfo.sent, p.cfo.held?.until]).toEqual(["2026-11-16 08:00", "2026-11-16 08:45", "2026-11-16 08:45"]);
    expect(p.cfo.card.trust.note).toContain("08:40");
  });
  it("alerts the Data Engineer at 02:30, when lag passes 30 minutes, and stays quiet for short lags", () => {
    expect(p.de.alerts!.map((a) => a.ts)).toEqual(["2026-11-16 02:30", "2026-11-16 08:00"]);
    expect(p.de.card.facts.cause).toBe("PL-14");
    expect(p.de.quiet).toMatch(/7 Nov/);
  });
  it("still answers follow-ups, within each person's access", () => {
    for (const x of Object.values(p)) { expect(x.followUp.card.answered).toBe(true); expect(x.followUp.card.allowed).toBe(true); }
    expect(p.cfo.followUp.card.answer).toMatch(/^Yes\./);
    expect(p.de.followUp.card.facts.scope).toBe("table");
  });
  it("tells Marketing the India ads are paying for a broken checkout, with the US as a control", () => {
    const f = p.marketing.card.facts;
    expect(p.marketing.sent).toBe("2026-11-16 08:30");
    expect(f.cpuAfter as number).toBeGreaterThan(1.1 * (f.cpuBefore as number));
    expect(p.marketing.card.answer).toMatch(/India ads are paying for a broken checkout/);
    expect(p.marketing.followUp.card.answer).toContain("IN Search");
    expect(ask(ctx, "rep-rohan", "q", "funnelSpend", {}, AT.answers).allowed).toBe(false);
  });
  it("tells Procurement the pipeline plan is on track, and what a full reload would have cost", () => {
    const f = p.procurement.card.facts;
    expect(f.onTrack).toBe(true);
    expect(f.over as number).toBeGreaterThan(0);
    expect(p.procurement.followUp.card.answer).toMatch(/^No\./);
    expect(ask(ctx, "rep-rohan", "q", "vendorUsage", {}, AT.answers).allowed).toBe(false);
  });
});

describe("Steps 7 and 8: learning and the golden set", () => {
  it("declines go back to normal after the rollback", () => {
    const o = m.learning.decision.outcome;
    expect(o.during).toBeGreaterThan(5 * o.baseline);
    expect(o.normal).toBe(true);
  });
  it("the golden set passes 20 and flags 2 as not covered yet, without guessing", () => {
    const r = review(ctx, AT.answers);
    expect([r.pass, r.fail]).toEqual([20, 2]);
    expect(r.results.filter((x) => !x.pass).every((x) => !x.card.answered)).toBe(true);
  });
});

describe("the timeline", () => {
  it("has 8 steps, every scene listed, and runs about 5 minutes", () => {
    expect(H_STEPS).toHaveLength(8);
    for (const s of H_STEPS) expect(scenesOf(s.n, m).map((x) => x.id)).toEqual(STEP_SCENES[s.n]);
    const ms = beats(m).reduce((t, b) => t + b.ms, 0);
    expect(ms).toBeGreaterThan(4.5 * 60000);
    expect(ms).toBeLessThan(5.75 * 60000);
  });
  it("captions use the model's numbers, with no long dashes", () => {
    const all = H_STEPS.flatMap((s) => scenesOf(s.n, m).map((x) => x.caption)).join(" ");
    expect(all).toContain(`${m.health.incident.staleHours} hours stale`);
    expect(all).not.toMatch(/[–—]/);
  });
});
