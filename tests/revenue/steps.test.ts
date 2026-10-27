import { describe, expect, it } from "vitest";
import { DATA, SOURCES } from "@/lib/demos/revenue/data";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { forPersona } from "@/lib/demos/revenue/questions";
import {
  AREAS, CLUSTERS, FIXES, SYSTEM_META, areaOf, areas, biggestDuplicate, entries, explore, extractKpis, graphSearch,
  healthStats, keyQuestions, modelFindings, modelMap, readiness, sourceGaps, systems,
} from "@/lib/demos/revenue/steps";
import { TRAP_IDS } from "@/lib/demos/revenue/traps";
import { CARDS } from "@/lib/model/types";

const kb = buildRevenueKB(DATA);
const book = makeCtx(kb).book;
const findings = modelFindings(kb, SOURCES);

describe("Step 2: the context database, as the app's Step 2 shows it", () => {
  it("has the app's six areas, in its order, each holding something", () => {
    expect(AREAS).toEqual(CARDS);
    const cards = areas(kb, findings);
    expect(cards.map((c) => c.area)).toEqual([...CARDS]);
    for (const c of cards) expect(c.count, c.area).toBeGreaterThan(0);
    expect(cards.find((c) => c.area === "concept")).toMatchObject({ count: DATA.glossary.length, examples: ["ARR", "Churn", "Bookings"] });
  });
  it("blocks on ARR, the conflicting term the questions need, and warns on the rest", () => {
    expect(findings.map((f) => [f.level, f.title])).toEqual([
      ["blocking", "“ARR” has 2 competing meanings"],
      ["warning", "“Churn” has 2 competing meanings"],
      ["warning", "The sales playbook is 85 days old"],
      ["warning", "No quota set for 2026"],
    ]);
    for (const f of findings) expect(kb.byId.has(f.cite.passage), f.title).toBe(true);
    const attention = Object.fromEntries(areas(kb, findings).map((c) => [c.area, c.attention]));
    expect(attention).toEqual({ concept: 2, document_class: 1, entity: 0, field: 0, rule: 1, metric: 1 });
  });
  it("covers the manager's questions, and holds back any that need ARR", () => {
    expect(keyQuestions("manager", findings, SOURCES).every((q) => !q.blockedBy)).toBe(true);
    const fin = keyQuestions("finance", findings, SOURCES), cro = keyQuestions("cro", findings, SOURCES);
    expect(fin.find((q) => q.q.id === "fin-1")!.blockedBy).toBe("ARR");
    expect(cro.find((q) => q.q.id === "cro-1")!.blockedBy).toBe("ARR");
    expect(cro.filter((q) => q.blockedBy)).toHaveLength(1);
    for (const q of keyQuestions("manager", findings, SOURCES)) expect(q.uses.length, q.q.text).toBeGreaterThan(0);
  });
  it("maps every link between passages and the accounts, deals and people in them", () => {
    const m = modelMap(kb);
    expect(m.relationships).toBe(kb.passages.reduce((n, p) => n + p.accounts.length + p.opps.length + p.reps.length, 0));
    expect(m.top[0]).toMatchObject({ id: "u-alex", label: "Alex Abara" });
    expect(m.top.map((x) => x.links)).toEqual([...m.top.map((x) => x.links)].sort((a, b) => b - a));
  });
});

describe("Step 3: sources, grouped by the system they live in", () => {
  const all = systems(kb, SOURCES);
  it("puts each of the 11 sources in exactly one of 9 systems, each with its connector", () => {
    expect(all).toHaveLength(9);
    expect(all.flatMap((s) => s.rows.map((r) => r.id)).sort()).toEqual(SOURCES.map((s) => s.id).sort());
    for (const s of all) expect(SYSTEM_META[s.name], s.name).toBeDefined();
    expect(all.reduce((n, s) => n + s.passages, 0)).toBe(kb.passages.length);
    expect(all.reduce((n, s) => n + s.pii, 0)).toBe(kb.pii.total);
  });
  it("flags the stale playbook in the wiki, and nothing else", () => {
    expect(all.flatMap((s) => s.stale.map((r) => `${s.name}: ${r.title}, ${r.days} days`))).toEqual(["Wiki: Sales playbook, 85 days"]);
  });
  it("opens the call recorder on the Orbitline call, already scrubbed", () => {
    const calls = entries(kb, "call_transcripts");
    expect(calls).toHaveLength(DATA.calls.length);
    expect(calls[0]).toMatchObject({ ref: "CALL-01", title: "Orbitline: pricing and timeline" });
    const text = calls[0].passages.map((p) => p.text).join(" ");
    expect(text).toContain("[phone]");
    expect(text).not.toMatch(/555/);
  });
  it("says what no source supplies, and who owns each gap", () => {
    const owners = sourceGaps(kb).map((g) => g.owner);
    expect(owners).toEqual(expect.arrayContaining(["Ines Iqbal", "Gia Gold", "Rae Lind"]));
  });
});

describe("Step 4: what extraction produced", () => {
  it("files every passage under one of the six areas, and every area gets some", () => {
    const n = AREAS.map((a) => kb.passages.filter((p) => areaOf(p) === a).length);
    expect(n.reduce((a, b) => a + b, 0)).toBe(kb.passages.length);
    for (const x of n) expect(x).toBeGreaterThan(0);
  });
  it("shows the app's ten KPIs, counted from the records", () => {
    const k = extractKpis(kb, book, SOURCES, "manager");
    expect(k.map((x) => x.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const by = (t: string) => k.find((x) => x.title === t)!.value;
    expect(by("Sources processed")).toBe("11");
    expect(by("Knowledge fragments")).toBe(String(kb.passages.length));
    expect(by("Source traceability")).toBe("100%");
    expect(by("PII removed")).toBe(String(kb.pii.total));
    expect(by("Relationships established")).toBe(modelMap(kb).relationships.toLocaleString("en-US"));
    expect(by("Business question coverage")).toBe(`4 of ${forPersona("manager").length}`);
  });
  it("lands a search for Halcyon on the deal entered three times, with its duplicates", () => {
    const hit = graphSearch(book, "Halcyon")!;
    expect(hit.opp.id).toBe("OPP-105");
    expect(biggestDuplicate(book)).toEqual({ id: "OPP-105", name: "Halcyon", times: 3 });
    const g = explore(kb, book, hit.opp.id);
    expect(g.edges.filter((e) => e.kind === "conflicts with").map((e) => e.node.id)).toEqual(["OPP-106", "OPP-107"]);
    expect(g.edges.find((e) => e.kind === "belongs to")!.node.label).toBe("Halcyon Retail Group");
    expect(g.edges.find((e) => e.kind === "owned by")!.node.label).toBe("Cam Costa");
    expect(g.edges.filter((e) => e.kind === "mentioned in").length).toBeGreaterThan(0);
    for (const e of g.edges) expect(kb.byId.get(e.node.cite.passage)!.text, e.node.label).toContain(e.node.cite.quote.replace(/…$/, ""));
  });
});

describe("Step 5: clusters, fixes and readiness", () => {
  it("puts each trap in exactly one cluster, with a fix for each", () => {
    expect(CLUSTERS.flatMap((c) => c.traps).sort()).toEqual([...TRAP_IDS].sort());
    for (const id of TRAP_IDS) expect(FIXES[id].length, id).toBeGreaterThan(0);
  });
  it("counts how wide the traps reach", () => {
    expect(healthStats(kb, book)).toMatchObject({ found: 10, sources: 11 });
    expect(healthStats(kb, book).deals).toBeGreaterThan(5);
  });
  it("raises readiness as traps are resolved one by one", () => {
    const at = (n: number) => readiness(kb, book, Object.fromEntries(TRAP_IDS.slice(0, n).map((id) => [id, { how: "ai" as const, choice: FIXES[id][0] }])), [], SOURCES).score;
    const scores = TRAP_IDS.map((_, i) => at(i + 1));
    expect(at(0)).toBeLessThan(scores[0]);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
  });
});

describe("plain language on the new screens", () => {
  it("has no long dashes in anything they show", () => {
    const text = JSON.stringify([findings, areas(kb, findings), systems(kb, SOURCES).map((s) => s.meta), extractKpis(kb, book, SOURCES, "manager"), CLUSTERS, sourceGaps(kb)]);
    expect(text).not.toMatch(/[—–]/);
  });
});
