/** Step 2, the context database: seeded from the domain and Step 1, edited through actions, checked, versioned and portable. */
import { afterAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { loadModelTemplate, loadPack } from "@/lib/content";
import { mod } from "@/lib/domains";
import * as I from "@/lib/engine/intent";
import { applyModelActions } from "@/lib/model/apply";
import { classifyDocument, itemEvidence } from "@/lib/model/evidence";
import { diffModels, exportModel, parseImport } from "@/lib/model/io";
import { readiness } from "@/lib/model/readiness";
import { draftModel } from "@/lib/model/seed";
import { sectionsOf } from "@/lib/model/sections";
import * as M from "@/lib/model/service";
import { CARDS, missingRequired, type ContextModel } from "@/lib/model/types";
import * as S from "@/lib/services";
import { newUser } from "./helpers";

afterAll(closePool);

function stepOne(domain: string) {
  const pack = loadPack(domain);
  let st = I.setSubdomains(pack, I.initIntent(pack, []), [pack.subdomains![0].id, pack.subdomains![1].id]);
  for (const q of I.questionsFor(pack, st).slice(0, 2)) st = I.toggleQuestion(pack, st, q.id);
  st = I.pin(pack, st, pack.ambiguous_terms[0].term, pack.ambiguous_terms[0].options[0].id);
  st = I.leaveOpen(st, pack.ambiguous_terms[1].term);
  return { pack, st, profile: I.profile(pack, st) };
}
const seed = (domain: string, withProfile = true) => {
  const { pack, profile } = stepOne(domain);
  return draftModel({ pack, template: loadModelTemplate(domain), profile: withProfile ? profile : null, scopePersona: mod(domain).scopePersona, now: "2024-10-01" });
};

describe("seeding from the domain and Step 1 (not from documents)", () => {
  for (const domain of ["drilling", "lending", "sales"]) {
    it(`${domain}: every overview family has items, all with origins, and no document facts`, () => {
      const m = seed(domain);
      for (const f of CARDS) expect(m.items.filter((i) => i.family === f).length, f).toBeGreaterThan(0);
      expect(m.items.every((i) => i.origins.length > 0)).toBe(true);
      // Data-specific findings (duplicates, metric rigs, thousands) are discovered later, not templated.
      expect(m.items.some((i) => i.id.startsWith("exception."))).toBe(false);
      expect(m.links.every((l) => m.items.some((i) => i.id === l.src) && m.items.some((i) => i.id === l.dst))).toBe(true);
    });
  }
  for (const domain of ["drilling", "lending", "sales"]) {
    it(`${domain}: starts complete, with 200+ industry items per card, each family filled with its own defaults`, () => {
      const m = seed(domain);
      for (const f of CARDS) expect(m.items.filter((i) => i.family === f).length, f).toBeGreaterThanOrEqual(200);
      const ids = m.items.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const it of m.items) {
        expect(missingRequired(it), it.id).toEqual([]);
        expect(it.owner && it.label && (it.family === "concept" ? it.meaning?.definition : it.description), it.id).toBeTruthy();
        expect(it.importance?.risk && it.time?.reviewEveryDays && it.usage?.searchTerms?.length && it.usage?.answerFormat, it.id).toBeTruthy();
        // Each family has its own shape: no shared filler.
        expect(it.scope?.products ?? it.scope?.locations ?? it.evidence?.gaps, it.id).toBeUndefined();
        if (it.family !== "concept" && !it.ambiguity) expect(it.meaning?.definition ?? it.meaning?.literal ?? it.meaning?.examples, it.id).toBeUndefined();
        if (it.family === "concept") expect(it.meaning?.synonyms?.length && it.meaning?.examples?.length && it.meaning?.misunderstandings?.length, it.id).toBeTruthy();
        if (it.family === "field" || it.family === "entity" || it.family === "document_class") expect(it.scope, it.id).toBeUndefined();
        if (it.family === "document_class") {
          const secs = sectionsOf(it);
          expect(secs.length, it.id).toBeGreaterThanOrEqual(1);
          expect(secs.every((x) => x.purpose && x.contains.length && x.id.startsWith(`${it.id}#`)), it.id).toBe(true);
        }
      }
      const rfq = (m.items.find((i) => i.family === "document_class" && /\bRFQ\b/.test(i.name)) ?? m.items.find((i) => i.family === "document_class" && /\bRFP\)/.test(i.name)))!;
      expect(rfq, "an RFQ document class").toBeTruthy();
      expect(sectionsOf(rfq).map((x) => x.name).join(" | ")).toMatch(/Scope .*(Commercial terms|Pricing).*(Terms and conditions|Contract terms)/);
      expect(sectionsOf(rfq).filter((x) => x.required).length).toBeGreaterThanOrEqual(3);
      // Relationships the content implies, valid and capped.
      expect(m.links.every((l) => ids.includes(l.src) && ids.includes(l.dst))).toBe(true);
      const defines = m.links.filter((l) => l.kind === "defines");
      expect(defines.length).toBeGreaterThan(50);
      const perTarget = new Map<string, number>();
      for (const l of defines) perTarget.set(l.dst, (perTarget.get(l.dst) ?? 0) + 1);
      expect(Math.max(...perTarget.values())).toBeLessThanOrEqual(3);
      expect(m.links.some((l) => l.kind === "states")).toBe(true);
      // Defaults don't make readiness noisy: no missing definitions or owners anywhere.
      const r = readiness(m, { questions: [], evidence: {}, extracted: false, now: "2024-10-01" });
      expect(r.findings.filter((f) => f.kind === "missing_definition" || f.kind === "missing_owner" || f.kind === "undefined_dependency")).toEqual([]);
    });
  }
  it("Step 1 shapes it: pinned meanings resolve, open ones stay open, questions mark what's required", () => {
    const { pack, profile } = stepOne("drilling");
    const m = seed("drilling");
    const pinned = m.items.find((i) => i.id === "term.downtime")!;
    expect(pinned.ambiguity?.resolution).toBe("resolved");
    expect(pinned.ambiguity?.alternatives.find((a) => a.status === "chosen")?.id).toBe(pack.ambiguous_terms[0].options[0].id);
    expect(pinned.origins.some((o) => o.kind === "pinned")).toBe(true);
    const open = m.items.find((i) => i.ambiguity && i.origins.some((o) => o.kind === "pinned" && o.note.includes("Left open")))!;
    expect(open.ambiguity?.resolution).toBe("open");
    expect(open.learning?.openQuestions?.length).toBe(1);
    for (const q of profile.confirmed_questions) expect(m.items.some((i) => i.required && i.usage?.questions?.includes(q.text)), q.text).toBe(true);
    expect(m.items.some((i) => i.origins.some((o) => o.kind === "focus_area"))).toBe(true);
    // Without Step 1, nothing is required by a question and nothing is resolved.
    const bare = seed("drilling", false);
    expect(bare.items.some((i) => i.usage?.questions?.length)).toBe(false);
    expect(bare.items.some((i) => i.ambiguity?.resolution === "resolved")).toBe(false);
  });
  it("scoped meanings carry their teams and roles", () => {
    const cpf = seed("drilling").items.find((i) => i.id === "metric.cost_per_foot")!;
    expect(cpf.ambiguity?.alternatives.map((a) => a.relation)).toEqual(["scoped_variant", "scoped_variant"]);
    expect(cpf.scope?.teams).toEqual(["finance", "ops"]);
    expect(cpf.scope?.roles).toContain("Drilling Cost Analyst");
  });
});

describe("actions", () => {
  const h = { kind: "human" as const, note: "test" };
  it("add, update, owner, alternatives, resolve, link: each recorded, with errors for bad input", () => {
    const m = seed("drilling", false);
    const r = applyModelActions(m, [
      { type: "add_item", item: { family: "document_class", name: "Well test report", description: "Flow test results." } },
      { type: "set_owner", id: "doc.well_test_report", owner: "Drilling Engineer" },
      { type: "update_item", id: "doc.well_test_report", patch: { spec: { sections: ["Summary", "Rates"] } } },
      { type: "add_alternative", id: "term.downtime", alternative: { label: "Rig not turning", definition: "Any time the bit isn't on bottom.", relation: "competing" } },
      { type: "resolve", id: "term.downtime", choose: "all_npt" },
      { type: "link", src: "doc.well_test_report", dst: "entity.wellbore", kind: "applies_to" },
      { type: "resolve", id: "term.downtime", choose: "nope" },
      { type: "add_item", item: { family: "concept", name: "Kick" } },
    ], h);
    expect(r.done).toHaveLength(6);
    expect(r.errors).toEqual(['"term.downtime" has no meaning "nope".'.replace('"term.downtime"', '"Downtime"'), '"term.kick" already exists.']);
    const doc = r.model.items.find((i) => i.id === "doc.well_test_report")!;
    expect(doc).toMatchObject({ owner: "Drilling Engineer", spec: { sections: ["Summary", "Rates"] } });
    expect(missingRequired(doc)).toEqual([]);
    const dt = r.model.items.find((i) => i.id === "term.downtime")!;
    expect(dt.ambiguity?.resolution).toBe("resolved");
    expect(dt.ambiguity?.alternatives.filter((a) => a.status === "rejected").map((a) => a.id).sort()).toEqual(["rig_not_turning", "unplanned_only"]);
    expect(dt.version).toBeGreaterThan(1);
    expect(m.items.find((i) => i.id === "term.downtime")!.ambiguity?.resolution).toBe("open"); // pure: input untouched
  });
  it("merge and split keep the knowledge and the relationships", () => {
    const m = seed("drilling", false);
    const merged = applyModelActions(m, [{ type: "merge", keep: "term.spud", drop: "term.kick" }], h).model;
    expect(merged.items.find((i) => i.id === "term.kick")!.status).toBe("superseded");
    expect(merged.items.find((i) => i.id === "term.spud")!.keys).toContain("term.kick");
    expect(merged.links.some((l) => l.kind === "supersedes" && l.dst === "term.kick")).toBe(true);
    const split = applyModelActions(m, [{ type: "split", id: "term.downtime", into: [{ name: "Planned downtime" }, { name: "Unplanned downtime" }] }], h).model;
    expect(split.links.filter((l) => l.src === "term.downtime" && l.kind === "narrower")).toHaveLength(2);
    expect(split.items.find((i) => i.id === "term.unplanned_downtime")!.meaning?.broader).toEqual(["term.downtime"]);
  });
});

describe("readiness, evidence, diff and import", () => {
  it("blockers for open meanings a question needs and uncovered questions; info (not warnings) for evidence before extraction", () => {
    const { profile } = stepOne("drilling");
    const m = seed("drilling");
    const questions = [...profile.confirmed_questions.map((q) => q.text), "Which basin has the highest gas readings?"];
    const r = readiness(m, { questions, evidence: {}, extracted: false });
    expect(r.findings.some((f) => f.kind === "uncovered_question" && f.severity === "blocker")).toBe(true);
    expect(r.findings.filter((f) => f.kind === "no_evidence").every((f) => f.severity === "info")).toBe(true);
    expect(r.total).toBe(3);
    expect(r.covered).toBeLessThan(3);
    const after = readiness(m, { questions, evidence: {}, extracted: true });
    expect(after.findings.some((f) => f.kind === "no_evidence" && f.severity === "warning")).toBe(true);
  });
  it("evidence comes only from what exists: classified documents, real columns and fragments", () => {
    const pack = loadPack("drilling");
    const m = seed("drilling");
    const classes = m.items.filter((i) => i.family === "document_class");
    expect(classifyDocument(pack.documents.find((d) => d.id === "npt_manual")!, classes)?.id).toBe("doc.npt_manual");
    expect(classifyDocument(pack.documents.find((d) => d.id === "finance_memo")!, classes)?.id).toBe("doc.cost_memo");
    const cat = { domain: "drilling", schema: "ridgeline", tables: ["daily_reports"], columns: [{ table: "daily_reports", name: "md_end", type: "double precision" }], byTable: {} };
    const ev = itemEvidence(m, [], cat, pack.documents);
    expect(ev["field.measured_depth_ft"]?.[0]).toMatchObject({ kind: "schema", label: "daily_reports.md_end (double precision)" });
    expect(ev["term.downtime"]).toBeUndefined();
  });
  it("diffs, exports and re-imports losslessly; bad files explain themselves", () => {
    const m = seed("lending");
    const b: ContextModel = applyModelActions(m, [{ type: "set_owner", id: "term.pull_through", owner: "Capital Markets" }, { type: "add_item", item: { family: "rule", name: "Weekend locks" } }], { kind: "human", note: "x" }).model;
    const d = diffModels(m, b);
    expect(d.added.map((x) => x.id)).toEqual(["rule.weekend_locks"]);
    expect(d.changed.find((c) => c.id === "term.pull_through")?.fields).toContain("owner");
    for (const f of ["yaml", "json"] as const) {
      const back = parseImport(exportModel(b, f), "lending");
      expect(back.errors).toEqual([]);
      expect(diffModels(b, back.model!).changed.length).toBe(0);
    }
    expect(parseImport("kind: context-model\ndomain: sales\nitems: [{id: x}]", "lending").errors).toEqual(['This model is for "sales", but your workspace is "lending".', "items[0] (x): needs a \"name\".", 'items[0] (x): needs a "family".']);
    expect(parseImport("{nope", "lending").errors[0]).toMatch(/Couldn't read the file/);
  });
});

describe("the model in a workspace", () => {
  it("the review deck keeps, sets aside and undoes industry defaults, each choice audited", async () => {
    const uid = await newUser("member");
    await S.saveProfile(uid, stepOne("drilling").st);
    const m = await M.ensureModel(uid);
    const [a, b] = m.items.filter((i) => i.family === "metric" && i.status === "draft").map((i) => i.id);
    await M.reviewItems(uid, [{ id: a, choice: "keep" }, { id: b, choice: "drop" }], "Ana");
    let cur = (await M.loadModel(uid))!;
    const kept = cur.items.find((i) => i.id === a)!;
    expect(kept.status).toBe("active");
    expect(kept.evidence?.verified?.by).toBe("Ana");
    expect(cur.items.find((i) => i.id === b)!.status).toBe("deprecated");
    expect((await M.itemHistory(uid, a))[0].source).toBe("review");
    await M.reviewItems(uid, [{ id: a, choice: "undo" }, { id: b, choice: "undo" }], "Ana");
    cur = (await M.loadModel(uid))!;
    expect(cur.items.find((i) => i.id === a)!.evidence?.verified).toBeUndefined();
    expect(cur.items.find((i) => i.id === a)!.status).toBe("draft");
    expect(cur.items.find((i) => i.id === b)!.status).toBe("draft");
    await expect(M.reviewItems(uid, [{ id: "metric.nope", choice: "keep" }], "Ana")).rejects.toThrow(/Nothing to review/);
  });
  it("seeds on first use, audits edits, proposals apply only when accepted, approval needs blockers fixed and warnings acknowledged", async () => {
    const uid = await newUser("member");
    const { st } = stepOne("drilling");
    await S.saveProfile(uid, st);
    let v = await M.modelView(uid);
    expect(v.cards.map((c) => c.family)).toEqual([...CARDS]);
    expect(v.cards.every((c) => c.count > 0 && c.examples.length > 0)).toBe(true);
    expect(v.approved).toBeNull();
    expect(v.questions.length).toBe(2);

    await M.editModel(uid, [{ type: "set_owner", id: "term.downtime", owner: "Ops Manager" }], "Tester", "assign owner");
    const hist = await M.itemHistory(uid, "term.downtime");
    expect(hist[0]).toMatchObject({ source: "human", actor: "Tester", reason: "assign owner" });
    expect(hist[0].after?.owner).toBe("Ops Manager");

    const pid = await M.propose(uid, "wis", "Add a class", "Wis thinks so", [{ type: "add_item", item: { family: "document_class", name: "Mud report" } }]);
    expect((await M.modelView(uid)).model.items.some((i) => i.id === "doc.mud_report")).toBe(false);
    expect((await M.listProposals(uid))[0].preview).toEqual(['Added document class "Mud report"']);
    await M.decideProposal(uid, pid!, true, "Tester");
    expect((await M.modelView(uid)).model.items.find((i) => i.id === "doc.mud_report")?.origins.some((o) => o.kind === "wis")).toBe(true);
    await expect(M.decideProposal(uid, pid!, true, "Tester")).rejects.toThrow(/already decided/);

    v = await M.modelView(uid);
    const blockers = v.readiness.findings.filter((f) => f.severity === "blocker");
    if (blockers.length) await expect(M.approveModel(uid, "Tester", [])).rejects.toThrow(/Fix \d+ blocking/);
    // Resolve every open meaning a question needs, then cover any uncovered question.
    for (const f of blockers.filter((x) => x.kind === "open_meaning")) {
      const it = v.model.items.find((i) => i.id === f.itemId)!;
      await M.editModel(uid, [{ type: "resolve", id: it.id, choose: it.ambiguity!.alternatives[0].id }], "Tester", "resolve");
    }
    for (const f of blockers.filter((x) => x.kind === "missing_definition")) {
      await M.editModel(uid, [{ type: "update_item", id: f.itemId!, patch: { meaning: { definition: "Defined by the team." }, spec: { formula: "x", statement: "x" } } }], "Tester", "define");
    }
    v = await M.modelView(uid);
    expect(v.readiness.findings.filter((f) => f.severity === "blocker")).toEqual([]);
    const warnings = v.readiness.findings.filter((f) => f.severity === "warning").map((f) => f.id);
    if (warnings.length) await expect(M.approveModel(uid, "Tester", [])).rejects.toThrow(/Acknowledge/);
    const { version } = await M.approveModel(uid, "Tester", warnings, "first approval");
    v = await M.modelView(uid);
    expect(v.approved).toBe(version);
    expect(v.model.items.every((i) => i.status !== "draft")).toBe(true);
    expect(v.versions[0]).toMatchObject({ kind: "approved", actor: "Tester" });

    // Editing an approved item puts it back to draft; the approved snapshot keeps the old one.
    await M.editModel(uid, [{ type: "update_item", id: "term.downtime", patch: { description: "Changed after approval" } }], "Tester", "tweak");
    v = await M.modelView(uid);
    expect(v.model.items.find((i) => i.id === "term.downtime")!.status).toBe("draft");
    expect(v.changedSinceApproved?.changed.map((c) => c.id)).toContain("term.downtime");
    await M.restoreVersion(uid, version, "Tester");
    v = await M.modelView(uid);
    expect(v.model.items.find((i) => i.id === "term.downtime")!.description).not.toBe("Changed after approval");
    expect(v.approved).toBe(version);
  });
  it("import previews before applying; a domain switch starts a fresh model; Step 1 edits become proposals once the model is edited", async () => {
    const uid = await newUser("member");
    const { st, pack } = stepOne("drilling");
    await S.saveProfile(uid, st);
    // Once someone has edited the model, a Step 1 change becomes a proposal instead of a re-draft.
    await M.editModel(uid, [{ type: "set_owner", id: "doc.glossary", owner: "Ops Manager" }], "Tester", "owner");
    const st2 = I.toggleQuestion(pack, st, I.questionsFor(pack, st).filter((q) => !I.isSelected(st, q.id))[0].id);
    await S.saveProfile(uid, st2);
    const props = await M.listProposals(uid);
    expect(props.map((p) => p.source)).toEqual(["profile"]);
    expect(props[0].preview.length).toBeGreaterThan(0);
    expect((await M.modelView(uid)).model.items.find((i) => i.id === "doc.glossary")!.owner).toBe("Ops Manager");
    const text = await M.exportCurrent(uid, "yaml");
    const edited = text.replace("name: Daily drilling report", "name: Daily drilling report (DDR)");
    const pv = await M.previewImport(uid, edited);
    expect(pv.errors).toEqual([]);
    expect(pv.diff?.changed.map((c) => c.id)).toEqual(["doc.daily_report"]);
    expect((await M.modelView(uid)).model.items.find((i) => i.id === "doc.daily_report")!.name).toBe("Daily drilling report");
    await M.applyImport(uid, edited, "Tester");
    expect((await M.modelView(uid)).model.items.find((i) => i.id === "doc.daily_report")!.name).toBe("Daily drilling report (DDR)");

    const lp = loadPack("lending");
    await S.saveProfile(uid, I.initIntent(lp, []));
    const v = await M.modelView(uid);
    expect(v.domain).toBe("lending");
    expect(v.model.items.some((i) => i.id === "doc.loan_file")).toBe(true);
    expect(v.versions).toEqual([]);
  });
});

describe("Wis on the context database", () => {
  it("explains, finds gaps and turns requests into proposals, never direct edits", async () => {
    const { wisModel, modelOffline } = await import("@/lib/wisModel");
    const uid = await newUser("member");
    await S.saveProfile(uid, stepOne("drilling").st);
    const v = await M.modelView(uid);
    expect(modelOffline("explain cost per foot", v)).toMatchObject({ emotion: "explaining", actions: [] });
    expect(modelOffline("what's missing?", v).emotion).toMatch(/analyzing|reassured/);
    const cases: [string, string][] = [
      ["add a document class for well test reports", "add_item"],
      ["split downtime into planned downtime and unplanned downtime", "split"],
      ["owner of cost per foot is Finance", "set_owner"],
      ["merge kick into spud", "merge"],
      ["rename spud to spud date", "update_item"],
      ["retire kick", "set_status"],
      ["cost per foot depends on footage", "link"],
      ["report day means midnight to midnight", "resolve"],
    ];
    for (const [text, type] of cases) expect(modelOffline(text, v).actions[0]?.type, text).toBe(type);
    const r = await wisModel(uid, [{ role: "user", text: "add a document class for well test reports" }]);
    expect(r.proposals).toBe(1);
    expect(r.messages[0].text).toContain("Suggested changes");
    expect((await M.modelView(uid)).model.items.some((i) => i.id === "doc.well_test_reports")).toBe(false);
    expect((await M.listProposals(uid))[0]).toMatchObject({ source: "wis", preview: ['Added document class "Well test reports"'] });
  });
});

describe("later steps use the model", () => {
  it("coverage, standards checks, extraction proposals, gaps and entries used", async () => {
    const D = await import("@/lib/model/downstream");
    const uid = await newUser("member");
    await S.saveProfile(uid, stepOne("drilling").st);
    await M.modelView(uid);
    const cov = (await D.modelCoverage(uid))!;
    expect(cov.rows.find((r) => r.id === "entity.rig")?.systems).toContain("Ridgeline data warehouse");
    expect(cov.rows.find((r) => r.id === "doc.npt_manual")?.systems).toContain("Engineering shared drive");
    expect(cov.filled).toBeGreaterThan(0);
    const checks = await D.modelChecks(uid);
    expect(checks.some((c) => c.check === "unmapped")).toBe(true);
    expect(checks.every((c) => c.table && c.detail)).toBe(true);

    // Extraction proposes what the documents state but the model lacks (e.g. the R-07 duplicates), once.
    await S.extractWorkspace(uid);
    const props = (await M.listProposals(uid)).filter((p) => p.source === "extraction");
    expect(props).toHaveLength(1);
    const added = props[0].actions.map((a) => (a.type === "add_item" ? a.item.id : ""));
    expect(added).toContain("exception.duplicate_reports");
    expect(added).not.toContain("term.downtime");
    await S.extractWorkspace(uid);
    expect((await M.listProposals(uid)).filter((p) => p.source === "extraction")).toHaveLength(1);

    const ctx = await S.contextView(uid);
    const dt = ctx.fragments.find((f) => f.key === "term.downtime" && f.source_id !== "intent_profile")!;
    expect(ctx.filing[dt.id]).toEqual({ id: "term.downtime", name: "Downtime" });
    const gaps = (await D.modelGaps(uid))!;
    expect(gaps.extracted).toBe(true);
    expect(gaps.unfiled.some((f) => f.key === "exception.duplicate_reports")).toBe(true);

    const a = await S.ask(uid, "How many hours of downtime did the fleet have in total?", null);
    expect(a.modelUsed.map((m) => m.id)).toContain("term.downtime");

    // Evidence now comes from the extracted passage.
    const v = await M.modelView(uid);
    expect(v.evidence["term.downtime"]?.some((e) => e.kind === "fragment" && e.quote)).toBe(true);
    expect(v.extracted).toBe(true);
  });
});
