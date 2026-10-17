import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { answer, permissionCheck, sanityChecks } from "@/lib/engine/answer";
import { loadCatalog, type Catalog } from "@/lib/engine/catalog";
import { cosine, embed } from "@/lib/engine/embed";
import { LIT_THRESHOLD, retrieve } from "@/lib/engine/retrieve";
import { route } from "@/lib/engine/router";
import { ALL, RESOLVED, memFor } from "./helpers";

let cat: Catalog;
beforeAll(async () => {
  cat = await loadCatalog();
});
afterAll(closePool);

describe("router", () => {
  it.each([
    ["What were the total downtime hours by rig in Q2 2024?", "metric", "definitions"],
    ["What is the latest hookload reading for wellbore W-017-MB?", "lookup", "value_lists"],
    ["Which wells are currently drilling?", "rule_check", "graph"],
    ["Tell me about mud", "fuzzy", "text"],
  ])("%s -> %s", (q, cls, store) => {
    const r = route(q);
    expect(r.class).toBe(cls);
    expect(r.store).toBe(store);
  });
  it("marks time-bounded questions as temporal and adds the reporting section", () => {
    const r = route("NPT hours in March 2024");
    expect(r.temporal).toBe(true);
    expect(r.sections).toContain("reporting");
  });
  it("extracts entities", () => {
    expect(route("cost per foot of W-001-MB on R-01").entities.sort()).toEqual(["R-01", "W-001-MB"]);
  });
});

describe("embeddings", () => {
  it("are normalised and similar for similar text", () => {
    const a = embed("downtime hours by rig"), b = embed("rig downtime hours"), c = embed("sensor alarm thresholds for gas");
    expect(Math.abs(cosine(a, a) - 1)).toBeLessThan(0.01);
    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c));
  });
});

describe("spreading retrieval", () => {
  const mem = memFor(ALL, [RESOLVED]);
  const lit = (q: string) => retrieve(q, mem, route(q)).lit;
  const keys = (q: string) => lit(q).map((l) => mem.fragments.find((f) => f.id === l.id)!.key);
  it("lights the matching definition", () => {
    expect(keys("total downtime hours")).toContain("term.downtime");
  });
  it("spreads glow along links, fading with distance", () => {
    const q = "For the finance report, what was the cost per foot of wellbore W-001-MB?";
    const r = retrieve(q, mem, route(q));
    const footage = r.all.find((x) => mem.fragments.find((f) => f.id === x.id)!.key === "term.footage")!;
    expect(footage.glow).toBeGreaterThan(0);
    const hop1 = r.all.filter((l) => l.hop === 1);
    expect(hop1.length).toBeGreaterThan(0);
    const via = r.all.find((l) => l.id === hop1[0].via)!;
    expect(hop1[0].glow).toBeLessThan(via.glow);
  });
  it("lights both sides of a conflict", () => {
    const l = keys("What is the cost per foot of W-001-MB?").filter((k) => k === "metric.cost_per_foot");
    expect(l.length).toBe(2);
  });
  it("lights the report-day rule for time-bounded event questions", () => {
    expect(keys("What were the total downtime hours by rig in Q2 2024?")).toContain("rule.report_day");
  });
  it("always includes front-of-mind fragments", () => {
    const m = memFor(["glossary"]);
    m.fragments[0].tier = "front_of_mind";
    const r = retrieve("completely unrelated words", m, route("completely unrelated words"));
    expect(r.lit.find((l) => l.id === m.fragments[0].id)?.front).toBe(true);
  });
  it("sends far fewer tokens than everything", () => {
    const r = retrieve("Which wells are currently drilling?", mem, route("Which wells are currently drilling?"), { everythingTokens: 4000 });
    expect(r.tokensSent).toBeLessThan(r.tokensEverything / 4);
    expect(r.lit.every((l) => l.glow >= LIT_THRESHOLD || l.front)).toBe(true);
  });
  it("weights link strength", () => {
    const weak = memFor(ALL, [RESOLVED]);
    weak.links.forEach((l) => (l.strength = 0.05));
    const q = "For the finance report, what was the cost per foot of wellbore W-001-MB?";
    const g = (m: typeof weak) => retrieve(q, m, route(q)).all.find((l) => m.fragments.find((f) => f.id === l.id)?.key === "term.footage")?.glow ?? 0;
    expect(g(weak)).toBeLessThan(g(mem));
  });
});

describe("answer pipeline", () => {
  it("answers and checks a question end to end", async () => {
    const a = await answer({ question: "Which wells are currently drilling?", memory: memFor(ALL, [RESOLVED]), catalog: cat });
    expect(a.status).toBe("answered");
    expect(a.rows.length).toBeGreaterThan(0);
    expect(a.checks.map((c) => c.name)).toEqual(["permission", "row count", "value in expected range"]);
    expect(a.checks.every((c) => c.ok)).toBe(true);
  });
  it("abstains with did-you-mean on unanswerable questions", async () => {
    const a = await answer({ question: "What is each contractor's TRIR safety rate?", memory: memFor(ALL), catalog: cat });
    expect(a.status).toBe("abstained");
    expect(a.abstain?.reason).toBeTruthy();
  });
  it("abstains instead of guessing when it would rest on assumptions with little glow", async () => {
    const a = await answer({ question: "What were the total downtime hours by rig in Q2 2024?", memory: memFor([]), catalog: cat });
    expect(a.status).toBe("abstained");
    expect(a.abstain?.reason).toMatch(/assuming/);
  });
  it("reports a NULL latest reading as such", async () => {
    const a = await answer({ question: "What is the latest standpipe pressure reading for wellbore W-010-MB?", memory: memFor(ALL), catalog: cat });
    expect(a.rows).toEqual([[null]]);
    expect(a.checks.find((c) => c.name === "value in expected range")?.detail).toMatch(/NULL/);
  });
});

describe("checks", () => {
  it.each([
    ["DELETE FROM wells", false],
    ["SELECT 1; DROP TABLE wells", false],
    ["SELECT * FROM users", false],
    ["SELECT * FROM pg_catalog.pg_tables", false],
    ["WITH c AS (SELECT * FROM jobs) SELECT * FROM c", true],
    ["SELECT COUNT(*) FROM rigs WHERE rig_name = 'drop'", true],
  ])("permission: %s", async (sql, ok) => {
    expect(permissionCheck(sql, await loadCatalog()).ok).toBe(ok);
  });
  it("flags empty results and impossible values", () => {
    expect(sanityChecks("how many", ["n"], [])[0].ok).toBe(false);
    expect(sanityChecks("npt percentage", ["p"], [[140]])[1].ok).toBe(false);
    expect(sanityChecks("total hours", ["h"], [[-3]])[1].ok).toBe(false);
    expect(sanityChecks("cost per foot", ["c"], [[250]])[1].ok).toBe(true);
  });
});
