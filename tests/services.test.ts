import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool, one, q } from "@/lib/db";
import { createGuest, createInvite, login, signup } from "@/lib/auth/session";
import { initIntent, pin, swipe } from "@/lib/engine/intent";
import { loadPack } from "@/lib/content";
import { loadFragments, loadLinks, getMeta } from "@/lib/engine/store";
import * as S from "@/lib/services";
import { newUser } from "./helpers";

let uid: string;
beforeAll(async () => {
  uid = await newUser("member");
});
afterAll(closePool);

describe("accounts", () => {
  it("invite-only signup, login, single-use invites", async () => {
    const admin = await one<{ id: string }>("SELECT id FROM users WHERE role = 'admin'");
    const code = await createInvite(admin!.id);
    const email = `new${Date.now()}@x.io`;
    const u = await signup(code, email, "New Person", "a long password");
    expect(u.role).toBe("member");
    expect((await login(email, "a long password")).id).toBe(u.id);
    await expect(login(email, "nope")).rejects.toThrow(/Wrong email/);
    await expect(signup(code, `other${Date.now()}@x.io`, "x", "a long password")).rejects.toThrow(/not valid/);
  });
  it("email-locked invites", async () => {
    const admin = await one<{ id: string }>("SELECT id FROM users WHERE role = 'admin'");
    const code = await createInvite(admin!.id, "only@x.io");
    await expect(signup(code, "someone@x.io", "x", "a long password")).rejects.toThrow(/different email/);
  });
  it("guest login creates a guest", async () => {
    expect((await createGuest()).role).toBe("guest");
  });
  it("bootstrap admin exists", async () => {
    expect((await login("admin@test.local", "admin-password")).role).toBe("admin");
  });
});

describe("synced state", () => {
  it("saves and loads", async () => {
    await S.saveState(uid, { persona: "ops_manager", history: ["a"] });
    expect(await S.loadState(uid)).toEqual({ persona: "ops_manager", history: ["a"] });
  });
});

describe("workflow through the services", () => {
  it("Step 1: saving the profile queues eval candidates and pins team definitions as fragments", async () => {
    const pack = loadPack("drilling");
    let st = initIntent(pack, ["Total downtime by rig?"]);
    st = swipe(pack, st, "q01", "yes");
    st = pin(pack, st, "downtime", "unplanned_only");
    const r = await S.saveProfile(uid, st);
    expect(r.pinned).toBe(1);
    expect(r.queued).toBe(2);
    expect((await S.getProfile(uid))?.pinned_definitions[0].term).toBe("downtime");
    const pinned = (await loadFragments(uid)).find((f) => f.source_id === "intent_profile");
    expect(pinned?.key).toBe("term.downtime");
    // the pinned definition alone answers a downtime question correctly
    const a = await S.ask(uid, "How many hours of downtime did the fleet have in total?", null);
    expect(a.sql).toContain("npt_category IN");
  });
  it("Step 2 & 3 views", async () => {
    const src = await S.sourcesView(uid);
    expect(src.fromProfile).toBe(true);
    expect(src.terms).toContain("downtime");
    expect((await S.messinessView(uid)).issues.length).toBeGreaterThan(5);
  });
  it("Step 4: extraction fills all three stores and keeps pinned fragments", async () => {
    const r = await S.extractWorkspace(uid);
    expect(r.fragments).toBeGreaterThan(30);
    const counts = await one<{ f: number; v: number; t: number }>(
      "SELECT (SELECT COUNT(*) FROM ctx.fragments WHERE workspace_id = $1)::int f, (SELECT COUNT(*) FROM ctx.fragment_vectors WHERE workspace_id = $1)::int v, (SELECT COUNT(*) FROM ctx.fragment_text WHERE workspace_id = $1)::int t",
      [uid],
    );
    expect(counts!.f).toBe(counts!.v);
    expect(counts!.f).toBe(counts!.t);
    expect((await loadFragments(uid)).some((f) => f.source_id === "intent_profile")).toBe(true);
    const view = await S.contextView(uid);
    expect(view.tokens.saved).toBeGreaterThan(0);
    expect(view.loadedDocs.length).toBe(9);
  });
  it("Step 4: ten extraction KPIs, each a distinct outcome with its measures", async () => {
    const { kpis: k, fragments } = await S.contextView(uid);
    const extracted = fragments.filter((f) => f.source_id !== "intent_profile");
    expect(k.documents.processed).toBeGreaterThan(5);
    expect(Object.values(k.documents.byKind).reduce((a, b) => a + b, 0)).toBe(k.documents.processed);
    expect(k.structured.tables).toBeGreaterThanOrEqual(3);
    expect(k.structured.rows).toBeGreaterThan(10);
    expect(k.structured.records).toBe(5);
    expect(k.fragments.total).toBe(extracted.filter((f) => f.status !== "rejected").length);
    expect(Object.values(k.fragments.byType).reduce((a, b) => a + b, 0)).toBe(k.fragments.total);
    expect(k.entities.unique).toBeGreaterThan(0);
    expect(k.entities.byType.some((e) => e.type === "Rig" && e.examples.every((x) => /^R-\d{2}$/.test(x)))).toBe(true);
    expect(k.relationships.total).toBe(Object.values(k.relationships.byKind).reduce((a, b) => a + b, 0) + k.relationships.filed + k.relationships.toDocuments);
    expect(k.traceability.withPassage).toBeLessThanOrEqual(k.traceability.withSource);
    expect(k.validation.active + k.validation.pending + k.validation.rejected).toBe(extracted.length);
    expect(k.rulesMetrics.rules + k.rulesMetrics.exceptions).toBeGreaterThan(0);
    expect(k.rulesMetrics.formulas).toBeGreaterThan(0);
    expect(k.lean.saved).toBe(k.lean.original - k.lean.lean);
    expect(k.questions.supported.length + k.questions.lacking.length).toBe(k.questions.total);
  });
  it("Step 4: extracted pieces sit in the context database's six areas, through existing links only", async () => {
    const v = await S.contextView(uid);
    expect(v.areas.map((a) => a.family)).toEqual(["concept", "document_class", "entity", "field", "rule", "metric"]);
    const extracted = v.fragments.filter((f) => f.source_id !== "intent_profile");
    for (const f of extracted) {
      const a = v.annotations[f.id];
      // Filed under an item => that item's family is its first area; the source document's class is shown too.
      if (v.filing[f.id]) expect(a.item?.id).toBe(v.filing[f.id]!.id);
      else expect(a.item).toBeNull();
      expect(a.location?.title).toBeTruthy();
      if (f.source_span) expect(a.location!.lines[0]).toBeGreaterThan(0);
      for (const m of a.mentions.entities) expect(f.original_text).toContain(m.value);
      for (const m of a.mentions.fields) expect(f.original_text).toContain(m.column);
    }
    expect(extracted.some((f) => v.annotations[f.id].areas.includes("document_class"))).toBe(true);
    expect(extracted.some((f) => v.annotations[f.id].mentions.entities.some((e) => e.entity.name === "Rig"))).toBe(true);
    // Database rows are shown as they are, with the database's field mappings, entities and rules.
    const t = v.tables.find((x) => x.name === "daily_reports")!;
    expect(t.mapped).toBeGreaterThan(0);
    const r = await S.tableRecords(uid, "daily_reports", 0);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.columns.some((c) => c.field)).toBe(true);
    expect(r.rows[0].entities.some((e) => e.entity.name === "Rig")).toBe(true);
    expect(r.rules.length).toBeGreaterThan(0);
    expect((await S.tableRecords(uid, "wells", 0)).entity?.name).toBe("Well");
    await expect(S.tableRecords(uid, "nope; drop table x", 0)).rejects.toThrow(/No such table/);
  });
  it("Step 4: re-extraction keeps memory strengths", async () => {
    const f = (await loadFragments(uid)).find((g) => g.key === "rule.report_day")!;
    await q("UPDATE ctx.fragments SET established = 0.77 WHERE id = $1", [f.id]);
    await S.extractWorkspace(uid);
    expect((await loadFragments(uid)).find((g) => g.id === f.id)!.established).toBeCloseTo(0.77);
  });
  it("Step 5: messiness is clustered, traced to the extracted tags it breaks, and gaps get ranked fixes", async () => {
    const m = await S.messinessView(uid);
    expect(m.extracted).toBe(true);
    expect(m.clusters.map((c) => c.id)).toEqual(["identity", "units", "gaps", "drift", "meaning", "standards", "extraction"]);
    expect(m.clusters.reduce((a, c) => a + c.issues.length, 0)).toBe(m.issues.length);
    expect(m.clusters.find((c) => c.id === "units")!.severity).toBe("high");
    // Root causes: tags (model items) whose fragments are unreliable because of a data issue.
    expect(m.rootCauses.length).toBeGreaterThan(0);
    for (const rc of m.rootCauses) {
      expect(rc.fragments.length).toBeGreaterThan(0);
      expect(rc.causes.every((c) => m.issues[c.issue] && c.fix.length > 10)).toBe(true);
    }
    expect(m.rootCauses.some((rc) => rc.causes.some((c) => c.check === "term_clash"))).toBe(true);
    // Every gap has a recommended way to handle it, best first.
    expect(m.gaps.length).toBeGreaterThan(0);
    for (const g of m.gaps) {
      expect(g.strategies[0].id).toBe(g.recommended);
      expect(g.strategies.every((s, i, a) => i === 0 || a[i - 1].score >= s.score)).toBe(true);
    }
    const g = m.gaps[0];
    const r = await S.applyGapStrategy(uid, g.table, g.column, g.recommended, "Ana");
    expect(r.done.join(" ")).toMatch(/Added rule/);
    const again = await S.applyGapStrategy(uid, g.table, g.column, g.strategies[g.strategies.length - 1].id, "Ana");
    expect(again.done.join(" ")).toMatch(/Updated/);
    // The choice shows up as a decision, and in the summary.
    const after = await S.messinessView(uid);
    expect(after.decisions[`${g.table}.${g.column}`]?.strategy).toBe(g.strategies[g.strategies.length - 1].id);
    expect(after.kpis.decided).toBeGreaterThanOrEqual(1);
    expect(after.kpis.tables).toBeGreaterThan(0);
    expect(after.kpis.columns).toBeGreaterThanOrEqual(after.kpis.tables);
    expect(after.kpis.rowsAffected).toBeGreaterThan(0);
    expect(after.kpis.high).toBe(after.issues.filter((i) => i.severity === "high").length);
    expect(after.kpis.tagsAffected).toBe(after.rootCauses.length);
  });
  it("Step 5: every issue is explained in plain English and can be resolved, by a person or by Wis, with a record", async () => {
    const m = await S.messinessView(uid);
    expect(m.explanations.length).toBe(m.issues.length);
    for (const e of m.explanations) expect(`${e.how} ${e.means}`).not.toMatch(/SELECT|GROUP BY|HAVING/);
    expect(m.plans.every((p) => p.strategies.length && p.strategies[0].id === p.recommended && p.strategies.every((s, i, a) => i === 0 || a[i - 1].score >= s.score))).toBe(true);
    // Extraction can make tags messy too: short or cut passages, low confidence, uncertain document classes.
    const ex = m.issues.filter((i) => ["chunk_small", "low_confidence", "doc_class"].includes(i.check));
    expect(ex.length).toBeGreaterThan(0);
    expect(m.clusters.find((c) => c.id === "extraction")!.issues.length).toBe(ex.length);
    // Resolve with AI: Wis's recommendation, recorded as a rule, chosen by Wis on someone's behalf.
    const dup = m.issues.findIndex((i) => i.check === "duplicates");
    const r = await S.resolveIssue(uid, m.plans[dup].key, null, "Ana", true);
    expect(r.strategy).toBe("dedupe");
    // A misread piece sent for review becomes pending; the resolution says how and who.
    const low = m.issues.findIndex((i) => i.check === "low_confidence");
    await S.resolveIssue(uid, m.plans[low].key, "review", "Ana", false);
    const after = await S.messinessView(uid);
    const rec = after.resolutions[m.plans[dup].key];
    expect(rec.chosenBy).toBe("wis");
    expect(rec.label).toMatch(/Count each duplicate once/);
    expect(rec.effect.length).toBeGreaterThan(10);
    expect(after.resolutions[m.plans[low].key].by).toBe("Ana");
    const piece = (await loadFragments(uid, true)).find((f) => f.id === m.plans[low].fragmentIds[0])!;
    expect(piece.status).toBe("pending");
    expect(after.kpis.issuesResolved).toBeGreaterThanOrEqual(2);
    await expect(S.resolveIssue(uid, "nope:x:y", "dedupe", "Ana", false)).rejects.toThrow(/no longer/);
    await expect(S.resolveIssue(uid, m.plans[dup].key, "made_up", "Ana", false)).rejects.toThrow(/doesn't apply/);
    await S.reviewFragment(uid, piece.id, "accept");
  });
  it("Step 5: health finds the conflict by running both definitions, then resolution clears it", async () => {
    const h = await S.healthView(uid);
    const c = h.issues.find((i) => i.kind === "conflict" && i.conflictKey === "metric.cost_per_foot")!;
    expect(c.severity).toBe("high");
    expect(c.evidence).toHaveLength(2);
    expect(c.evidence![0].value).not.toEqual(c.evidence![1].value);
    expect(h.issues.some((i) => i.kind === "dragons")).toBe(true);
    expect(h.score).toBeLessThan(100);
    const m = await S.messinessView(uid);
    const clash = m.issues.findIndex((i) => i.check === "term_clash" && i.column === "cost per foot");
    await S.settleConflict(uid, { key: "metric.cost_per_foot", mode: "branch", default_scope: "finance" }, "Ana");
    const h2 = await S.healthView(uid);
    // Branching the tested conflict settles the same term's clash in the documents too, so it isn't asked twice.
    const m2 = await S.messinessView(uid);
    if (clash >= 0) expect(m2.resolutions[m.plans[clash].key]?.strategy).toBe("scoped");
    expect(m2.readiness.parts.find((p) => p.id === "conflicts")!.score).toBeGreaterThan(m.readiness.parts.find((p) => p.id === "conflicts")!.score);
    expect(m2.health.some((x) => x.kind === "low_confidence" || x.kind === "too_short")).toBe(false);
    expect(h2.issues.find((i) => i.conflictKey === "metric.cost_per_foot" && i.severity === "high")).toBeUndefined();
    expect((await getMeta(uid)).resolved_conflicts).toHaveLength(1);
  });
  it("Step 5: catalogue metric vs manual is flagged with a prefer-higher-trust fix", async () => {
    const h = await S.healthView(uid);
    const c = h.issues.find((i) => i.kind === "conflict" && i.conflictKey === "term.downtime");
    expect(c?.fix).toMatch(/higher-trust/);
  });
  it("Step 5: reviewing a fragment versions it", async () => {
    const f = (await loadFragments(uid)).find((g) => g.trust_grade === "D")!;
    const before = (await S.versions(f.id)).length;
    await S.reviewFragment(uid, f.id, "reject");
    expect((await loadFragments(uid, true)).find((g) => g.id === f.id)!.status).toBe("rejected");
    expect((await S.versions(f.id)).length).toBe(before + 1);
  });
  it("Steps 6–7: ask logs the route, lit fragments and use", async () => {
    const a = await S.ask(uid, "Which wells are currently drilling?", null);
    expect(a.status).toBe("answered");
    expect(a.route.class).toBe("rule_check");
    expect(a.used.length).toBeGreaterThan(0);
    const log = await one<{ used: string[] }>("SELECT used FROM ctx.query_log WHERE id = $1", [a.queryId]);
    expect(log!.used).toEqual(a.used);
    expect(a.tokensSent).toBeLessThan(a.tokensEverything);
  });
  it("Step 8: thumbs up strengthens links and records co-use", async () => {
    const a = await S.ask(uid, "What was the total footage drilled by each rig in Q2 2024, in feet?", null);
    const before = await loadLinks(uid);
    const r = await S.feedback(uid, a.queryId, "up");
    expect(r.kind).toBe("strengthened");
    const after = await loadLinks(uid);
    expect(after.filter((l) => l.kind === "co_used").length).toBeGreaterThanOrEqual(before.filter((l) => l.kind === "co_used").length);
  });
  it("Step 8: thumbs down + hint -> proposal -> approval -> re-ask passes", async () => {
    const q1 = "Which wellbores have not yet reached their planned total depth?";
    const a = await S.ask(uid, q1, null);
    const r = await S.feedback(uid, a.queryId, "down", "should be 8 rows");
    expect(r.kind).toBe("proposal");
    if (r.kind !== "proposal") return;
    expect(r.proposal!.kind).toBe("learned_rule");
    await S.approveProposal(uid, r.proposal!);
    const again = await S.ask(uid, q1, null);
    expect(again.rows.length).toBe(8);
    expect((await getMeta(uid)).corrections).toBe(1);
  });
  it("Step 9: consolidation moves fragments between tiers; memory view reports hit rate", async () => {
    const r = await S.consolidateWorkspace(uid);
    expect(Object.values(r.counts).reduce((a, b) => a + b, 0)).toBeGreaterThan(30);
    const m = await S.memoryView(uid);
    expect(m.queries).toBeGreaterThan(0);
    expect(m.lastConsolidated).not.toBeNull();
  });
  it("workspace accuracy on the eval set reflects context + learning", async () => {
    const acc = await S.workspaceAccuracy(uid);
    expect(acc.correct).toBeGreaterThanOrEqual(48);
  });
  it("overview and admin summaries", async () => {
    const o = await S.overview(uid);
    expect(o.fragments).toBeGreaterThan(30);
    expect(o.corrections).toBe(1);
    const adm = await S.adminOverview();
    expect(adm.users.length).toBeGreaterThan(0);
    expect(adm.evalCandidates.length).toBeGreaterThan(0);
  });
  it("app feedback is stored", async () => {
    await S.appFeedback(uid, "love the glow", "/steps/retrieval");
    expect((await S.adminOverview()).feedback.some((f) => f.question === "love the glow")).toBe(true);
  });
  it("workspaces are isolated", async () => {
    const other = await newUser("guest");
    expect((await loadFragments(other)).length).toBe(0);
    const a = await S.ask(other, "Which wells are currently drilling?", null);
    expect(a.used).toEqual([]);
  });
});
