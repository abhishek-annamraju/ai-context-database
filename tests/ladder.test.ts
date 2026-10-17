import { afterAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { loadCatalog } from "@/lib/engine/catalog";
import { runLadder, RUNGS } from "@/lib/engine/ladder";

afterAll(closePool);

describe("the accuracy ladder", async () => {
  const res = await runLadder(await loadCatalog());
  const acc = (name: string) => res.rungs.find((r) => r.name.startsWith(name))!.correct;
  it("has a rung per step of the story", () => {
    expect(res.rungs.map((r) => r.name)).toEqual(RUNGS.map((r) => r.name));
  });
  it("starts at the schema-only baseline", () => {
    expect(acc("Schema only")).toBe(15);
  });
  it("climbs as documents are added", () => {
    expect(acc("+ Glossary")).toBeGreaterThan(acc("Schema only"));
    expect(acc("+ NPT manual")).toBeGreaterThan(acc("+ Reporting standard"));
    expect(acc("+ Wiki")).toBeGreaterThan(acc("Conflict resolved"));
  });
  it("dips when the conflicting memo arrives and recovers once resolved", () => {
    expect(acc("+ Ops memo")).toBeLessThan(acc("+ Finance memo"));
    expect(acc("Conflict resolved")).toBeGreaterThan(acc("+ Finance memo"));
  });
  it("reaches every answerable question after learning, and never guesses on unanswerable ones", () => {
    const last = res.rungs[res.rungs.length - 1];
    expect(last.correct).toBe(last.total);
    expect(res.rungs.every((r) => r.guessed_unanswerable === 0)).toBe(true);
  });
  it("heatmap credits each question to the rung that fixed it", () => {
    const g02 = res.heatmap.find((h) => h.id === "g02")!;
    expect(g02.fixedBy).toBe("+ Glossary");
    expect(res.heatmap.find((h) => h.id === "w01")!.fixedBy).toBe("+ Wiki / Slack");
  });
  it("10 corrections lift a thin context", () => {
    expect(res.learningExperiment.after).toBeGreaterThan(res.learningExperiment.before + 5);
    expect(res.learningExperiment.corrections.length).toBeLessThanOrEqual(10);
  });
  it("sends a fraction of the tokens", () => {
    expect(res.tokens.sentAvg * 5).toBeLessThan(res.tokens.everythingAvg);
  });
});
