import { describe, expect, it } from "vitest";
import { buildLinks, docDate, extractOffline, TRUST_BY_KIND } from "@/lib/engine/extract";
import { checkLean, compress, facts, strip } from "@/lib/engine/lean";
import { RECOGNIZERS } from "@/lib/engine/recognizers";
import { FRAGMENT_TYPES } from "@/lib/engine/types";
import { ALL } from "./helpers";

const ex = extractOffline(ALL, { idPrefix: "t" });
const byKey = (k: string) => ex.fragments.filter((f) => f.key === k);

describe("offline extraction", () => {
  it("produces fragments of the spec's types", () => {
    for (const f of ex.fragments) expect(FRAGMENT_TYPES).toContain(f.type);
    expect(new Set(ex.fragments.map((f) => f.type)).size).toBeGreaterThanOrEqual(6);
  });
  for (const r of RECOGNIZERS) {
    it(`finds ${r.key}`, () => {
      const fs = byKey(r.key);
      expect(fs.length).toBeGreaterThan(0);
      for (const f of fs) {
        expect(f.original_text.length).toBeGreaterThan(10);
        expect(f.source_span).not.toBeNull();
      }
    });
  }
  it("parses payloads from the text", () => {
    expect(byKey("term.downtime")[0].payload.categories).toEqual(["Equipment Failure", "Stuck Pipe", "Well Control"]);
    expect(byKey("exception.metric_rigs")[0].payload).toMatchObject({ rigs: ["R-03", "R-11"], factor: 3.28084 });
    expect(byKey("value_set.alarm_thresholds")[0].payload.thresholds).toEqual({ gas: 400, standpipe_pressure: 4500, torque: 28, hookload: 320 });
    expect(byKey("exception.mob_included")[0].payload.contractors).toEqual(["Apex Drilling", "Kestrel Wireline"]);
    expect(byKey("term.kick")[0].payload.value).toBe("Well Control");
    expect(byKey("rule.report_day")[0].payload.start_hour).toBe(6);
  });
  it("keeps spans that point at the original text", () => {
    for (const f of ex.fragments.filter((g) => g.source_span)) expect(f.source_span!.end).toBeGreaterThan(f.source_span!.start);
  });
  it("grades trust by source kind", () => {
    expect(byKey("term.downtime")[0].trust_grade).toBe(TRUST_BY_KIND.manual);
    expect(byKey("exception.metric_rigs")[0].trust_grade).toBe("C");
    expect(byKey("metric.catalog.downtime_hours")[0].trust_grade).toBe("D");
  });
  it("turns wiki restatements into tribal facts", () => {
    expect(byKey("rule.report_day").map((f) => f.type).sort()).toEqual(["rule", "tribal_fact"]);
  });
  it("scopes the two cost-per-foot definitions and links them as a conflict", () => {
    const cpf = byKey("metric.cost_per_foot");
    expect(cpf.map((f) => f.scope).sort()).toEqual(["finance", "ops"]);
    expect(ex.links.some((l) => l.kind === "conflicts_with" && cpf.some((f) => f.id === l.src) && cpf.some((f) => f.id === l.dst))).toBe(true);
  });
  it("only extracts what the loaded documents say", () => {
    const g = extractOffline(["glossary"], { idPrefix: "g" });
    expect(g.fragments.every((f) => f.source_id === "glossary")).toBe(true);
    expect(g.fragments.some((f) => f.key === "term.downtime")).toBe(false);
  });
  it("links declared relations", () => {
    const kinds = new Set(ex.links.map((l) => l.kind));
    for (const k of ["defines", "applies_to", "derived_from", "conflicts_with"]) expect(kinds).toContain(k);
    expect(buildLinks([])).toEqual([]);
  });
  it("boosts freshness for the team's priority terms", () => {
    const a = extractOffline(["npt_manual"], { idPrefix: "a" }).fragments.find((f) => f.key === "term.downtime")!;
    const b = extractOffline(["npt_manual"], { idPrefix: "b", priorityTerms: ["downtime"] }).fragments.find((f) => f.key === "term.downtime")!;
    expect(b.fresh).toBeGreaterThan(a.fresh);
  });
  it("reads document dates", () => {
    expect(docDate("Owner: X. Effective: 2023-11-01. Applies")).toBe("2023-11-01");
    expect(docDate("no date here")).toBeNull();
  });
});

describe("lean text acceptance", () => {
  it("accepts a shorter text with the same facts", () => {
    const o = "The report day runs from 06:00 to 06:00 local rig time. It does not run midnight to midnight.";
    const lc = checkLean(o, compress(o));
    expect(lc.accepted).toBe(true);
    expect(lc.tokensLean).toBeLessThan(lc.tokensOriginal);
  });
  it("rejects a lean text that drops a fact", () => {
    expect(checkLean("Multiply R-03 and R-11 depths by 3.28084.", "Multiply R-03 depths by 3.28084.").missing).toContain("R-11");
  });
  it("rejects a lean text that adds a claim", () => {
    const lc = checkLean("Gas alarm above 400 ppm.", "Gas alarm above 400 ppm or 500 ppm.");
    expect(lc.accepted).toBe(false);
    expect(lc.added).toContain("500");
  });
  it("keeps negations as facts", () => {
    expect(facts("This is not the operator.")).toContain("#not");
    expect(checkLean("NULL is not the operator.", "NULL is the operator.").accepted).toBe(false);
  });
  it("summarises big tables (and the check then keeps the original)", () => {
    const table = ["| A | B |", "|---|---|", ...Array.from({ length: 12 }, (_, i) => `| W-${100 + i}-MB | ${i * 10} |`)].join("\n");
    expect(compress(table)).toMatch(/^Table of 12 rows/);
    expect(checkLean(table, compress(table)).accepted).toBe(false);
  });
  it("strips markdown", () => {
    expect(strip("**bold** and `code` and *em*")).toBe("bold and code and em");
  });
  it("generates up to five check questions", () => {
    expect(checkLean("R-03, R-11, 3.28084, 2024-07-01, Eagle North, EN-Block are facts.", "x").questions.length).toBeLessThanOrEqual(5);
  });
});
