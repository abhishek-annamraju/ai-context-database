import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { loadQuestions } from "@/lib/content";
import { loadCatalog, schemaDDL, type Catalog } from "@/lib/engine/catalog";
import { compile, parsePeriod } from "@/lib/engine/compile";
import { judge } from "@/lib/eval";
import { ALL, RESOLVED, memFor } from "./helpers";

let cat: Catalog;
beforeAll(async () => {
  cat = await loadCatalog();
});
afterAll(closePool);

describe("period parsing", () => {
  it.each([
    ["in Q2 2024", "2024-04-01", "2024-06-30"],
    ["during March 2024", "2024-03-01", "2024-03-31"],
    ["from 1 to 7 May 2024", "2024-05-01", "2024-05-07"],
    ["10-16 June 2024", "2024-06-10", "2024-06-16"],
    ["in February", "2024-02-01", "2024-02-29"],
    ["last month", "2024-09-01", "2024-09-30"],
  ])("%s", (text, from, to) => {
    expect(parsePeriod(text)).toMatchObject({ from, to });
  });
  it("does not read the verb 'may' as a month", () => {
    expect(parsePeriod("which rigs may need maintenance")).toBeNull();
  });
});

describe("catalog", () => {
  it("knows every source table and low-cardinality values", () => {
    expect(cat.tables).toHaveLength(10);
    expect(cat.byTable.events.find((c) => c.name === "npt_category")?.values).toContain("Stuck Pipe");
    expect(schemaDDL(cat)).toContain("daily_reports(");
  });
});

describe("compiler with the full context", () => {
  const mem = () => memFor(ALL, [RESOLVED]);
  for (const q of loadQuestions()) {
    it(`${q.id}: ${q.answerable ? "matches gold" : "abstains"}`, async () => {
      const r = compile(q.question, cat, { fragments: mem().fragments, resolutions: mem().resolutions });
      if (!q.answerable) return expect(r.kind).toBe("abstain");
      expect(r.kind).toBe("sql");
      if (r.kind !== "sql") return;
      const verdict = await judge(q, { sql: r.sql });
      // p01 needs a learned tolerance rule (Step 8); everything else is in the documents.
      expect(verdict.correct).toBe(q.id !== "p01");
    });
  }
});

describe("compiler behaviour", () => {
  const ctx = (docs: string[], extra = {}) => ({ fragments: memFor(docs).fragments, resolutions: [], ...extra });
  it("uses calendar days without the reporting standard, and says so", () => {
    const r = compile("NPT hours for rig R-02 in April 2024", cat, ctx([]));
    expect(r.kind === "sql" && r.sql).toContain("start_ts::date");
    expect(r.kind === "sql" && r.assumptions.join()).toMatch(/calendar days/);
  });
  it("shifts to the 06:00 report day once the standard is known", () => {
    const r = compile("NPT hours for rig R-02 in April 2024", cat, ctx(["reporting_standard"]));
    expect(r.kind === "sql" && r.sql).toContain("INTERVAL '6 hours'");
  });
  it("abstains on an unresolved cost-per-foot conflict", () => {
    const r = compile("What is the cost per foot of wellbore W-001-MB?", cat, ctx(["finance_memo", "ops_memo"]));
    expect(r.kind).toBe("abstain");
    expect(r.kind === "abstain" && r.conflict?.options).toHaveLength(2);
  });
  it("answers the conflict for an explicit persona", () => {
    const r = compile("What is the cost per foot of wellbore W-001-MB?", cat, ctx(["finance_memo", "ops_memo"], { persona: "ops_manager" }));
    expect(r.kind === "sql" && r.sql).toContain("ELSE mobilisation_usd");
  });
  it("uses the resolution's default scope when the question gives no signal", () => {
    const r = compile("What is the cost per foot of wellbore W-001-MB?", cat, { ...ctx(["finance_memo", "ops_memo"]), resolutions: [RESOLVED] });
    expect(r.kind === "sql" && r.sql).toContain("THEN mobilisation_usd ELSE 0");
  });
  it("explains why it can't answer TVD", () => {
    const r = compile("What was the TVD at TD for W-012-MB?", cat, ctx(["glossary"]));
    expect(r.kind === "abstain" && r.reason).toMatch(/not stored/);
  });
  it("refuses to guess an alarm threshold", () => {
    const r = compile("Which wellbores are currently in gas alarm?", cat, ctx([]));
    expect(r.kind === "abstain" && r.reason).toMatch(/threshold/);
  });
  it("abstains on words the schema can't explain", () => {
    const r = compile("What is the carbon intensity of each rig?", cat, ctx([]));
    expect(r.kind).toBe("abstain");
  });
  it("honours a learned suppression", () => {
    const frags = memFor(["reporting_standard"]).fragments;
    frags.push({ ...frags[0], id: "sup", key: "learned.suppress", type: "learned_rule", payload: { suppress: "rule.report_day" } });
    const r = compile("NPT hours for rig R-02 in April 2024", cat, { fragments: frags, resolutions: [] });
    expect(r.kind === "sql" && r.sql).toContain("start_ts::date");
    expect(r.kind === "sql" && r.used).toContain("sup");
  });
  it("answers simple schema questions with no context", () => {
    const r = compile("How many rigs does Ridgeline operate?", cat, ctx([]));
    expect(r).toMatchObject({ kind: "sql", sql: "SELECT COUNT(*) FROM rigs" });
  });
});
