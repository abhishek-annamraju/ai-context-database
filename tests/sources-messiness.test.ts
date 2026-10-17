import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { loadPack } from "@/lib/content";
import { loadCatalog, type Catalog } from "@/lib/engine/catalog";
import { messinessReport, termClash, type Issue } from "@/lib/engine/messiness";
import { coverage, defaultTerms, listResources, readResource } from "@/lib/engine/sources";
import { METRIC_RIGS } from "@/lib/sim/traps";
import manifest from "@/content/domains/drilling/trap_manifest.json";

const pack = loadPack("drilling");
let cat: Catalog;
let issues: Issue[];
beforeAll(async () => {
  cat = await loadCatalog();
  issues = await messinessReport(pack, cat);
});
afterAll(closePool);

describe("sources", () => {
  it("lists tables, documents, wiki and metrics YAML through the connector", () => {
    const r = listResources(pack, cat);
    expect(new Set(r.map((s) => s.kind))).toEqual(new Set(["table", "document", "wiki", "metrics_yaml"]));
    expect(r.every((s) => s.connector === "mcp")).toBe(true);
    expect(r.find((s) => s.table === "wells")?.uri).toBe("postgres://ridgeline/wells");
  });
  it("previews a table and a document", async () => {
    const r = listResources(pack, cat);
    const t = await readResource(pack, r.find((s) => s.table === "rigs")!);
    expect(t.rowCount).toBe(12);
    const d = await readResource(pack, r.find((s) => s.docId === "wiki")!);
    expect(d.text).toContain("R-07 March reports are duplicated");
  });
  it("coverage: documents explain terms the data never names", () => {
    const c = coverage(pack, cat, ["downtime", "alarm threshold"]);
    const by = Object.fromEntries(c.perSource.map((s) => [s.source.name, s]));
    expect(by["NPT classification manual"].covered).toContain("downtime");
    expect(by.events.covered).not.toContain("downtime");
    expect(c.uncovered).toEqual([]);
  });
  it("reports terms no source covers", () => {
    pack.key_terms.push({ term: "carbon intensity", synonyms: ["carbon", "co2"] });
    try {
      expect(coverage(pack, cat, ["carbon intensity", "NPT"]).uncovered).toEqual(["carbon intensity"]);
    } finally {
      pack.key_terms.pop();
    }
  });
  it("default terms put high priority first", () => {
    expect(pack.key_terms.find((t) => t.term === defaultTerms(pack)[0])?.priority).toBe("high");
  });
});

describe("messiness report (generic checks, no rules.yaml)", () => {
  const find = (check: string) => issues.filter((i) => i.check === check);
  it("finds the R-07 March duplicates", () => {
    const d = find("duplicates")[0];
    expect(d.source).toBe("daily_reports");
    expect(Object.keys(d.details!.by_rig_id as object)).toEqual(["R-07"]);
    expect(d.count).toBe(manifest.duplicatedRows);
  });
  it("finds the metric rigs", () => {
    expect(find("unit_mix")[0].details!.groups).toEqual([...METRIC_RIGS]);
  });
  it("flags NULL responsible party as meaningful missingness", () => {
    expect(find("nulls").some((i) => i.column === "responsible_party" && i.severity === "medium")).toBe(true);
  });
  it("finds re-sent sensor snapshots with NULL latest values", () => {
    expect(find("versioned_rows")[0].details!.latest_version_null).toBe(24);
  });
  it("finds the renamed field", () => {
    expect(find("renamed_value")[0].details).toEqual({ old: "Eagle North", new: "EN-Block" });
  });
  it("finds the stale Drilling statuses", () => {
    expect(find("stale_status")[0].details!.keys).toEqual(manifest.staleDrillingWells);
  });
  it("finds the Finance vs Ops clash", () => {
    const c = termClash(pack)[0];
    expect(c.column).toBe("cost per foot");
    expect([(c.details!.excludes as { doc: string }).doc, (c.details!.includes as { doc: string }).doc]).toEqual(["finance_memo", "ops_memo"]);
  });
  it("sorts by severity", () => {
    const order = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < issues.length; i++) expect(order[issues[i].severity]).toBeGreaterThanOrEqual(order[issues[i - 1].severity]);
  });
});
