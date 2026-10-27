import { describe, expect, it } from "vitest";
import { DATA } from "@/lib/demos/revenue/data";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { ACT, streamMs, titlePlan } from "@/lib/demos/player";
import { ASK, GRAPH_SEARCH, R_STEPS, STEP_SCENES, beats, demoFacts, scenesOf, type Run } from "@/lib/demos/revenue/script";
import { STEPS } from "@/lib/steps";

const kb = buildRevenueKB(DATA);
const facts = demoFacts(kb);
const run: Run = { skill: "forecast-prep", name: "Forecast call prep", generic: 2, grounded: 10, chars: 1800 };

describe("the /revenue-gtm-demo timeline", () => {
  it("plays the app's eight steps under the app's own names, with Step 6 as the comparison", () => {
    expect(R_STEPS.map((s) => s.title)).toEqual(STEPS.map((s) => s.title));
    expect(R_STEPS.map((s) => s.short)).toEqual(STEPS.map((s) => s.short));
    expect(R_STEPS[5].badge).toBe("Generic AI vs revenue context");
    for (const s of R_STEPS) expect(s.does, s.title).toHaveLength(3);
  });
  it("quotes numbers worked out from the data", () => {
    expect(facts).toMatchObject({ pii: kb.pii.total, passages: kb.passages.length, sources: 11, systems: 9, traps: 10, oldest: { days: 85 } });
    expect(facts.dup).toEqual({ name: "Halcyon", times: 3 });
    expect(facts.arr).toEqual({ finance: 270000, sales: 335000 });
    expect(facts.accuracy).toEqual({ schema: 4, context: 92, learning: 100 });
    expect(facts.readiness.start).toBeLessThan(facts.readiness.resolved);
    expect(facts.readiness.resolved).toBeLessThan(facts.readiness.learned);
    const said = R_STEPS.flatMap((s) => scenesOf(s.n, facts, run).map((x) => x.caption)).join(" | ");
    expect(said).toContain(`scrubbed first: ${facts.pii} details removed`);
    expect(said).toContain("find all 10 traps");
    expect(said).toContain("9 systems, 11 sources");
    expect(said).toContain(`See how it all connects: ${facts.links.toLocaleString("en-US")} links.`);
    expect(said).toContain("Halcyon is entered three times");
    expect(said).toContain("$270,000 for Finance, $335,000 for Sales");
    expect(said).toContain(`Readiness goes from ${facts.readiness.start} to ${facts.readiness.resolved}`);
    expect(said).toContain("Ten checks, computed: 2/10 against 10/10");
    expect(said).toContain("4% on CRM fields, 92% with context, 100% after learning");
    expect(said).not.toMatch(/[—–]/);
  });
  it("has one scene list per step, in the order the screens expect", () => {
    for (const s of R_STEPS) expect(scenesOf(s.n, facts, run).map((x) => x.id), s.title).toEqual(STEP_SCENES[s.n]);
    const ask = scenesOf(6, facts, run).find((x) => x.id === "a-ask")!;
    expect(ask).toMatchObject({ action: "type", text: ASK });
    expect(scenesOf(4, facts, run).find((x) => x.id === "x-graph")).toMatchObject({ action: "type", text: GRAPH_SEARCH, cue: "graph-search" });
  });
  it("gives each moment time to read its caption, and the answers time to write", () => {
    const b = beats(facts, run);
    expect(b[0]).toMatchObject({ kind: "title", step: 1, ms: titlePlan(R_STEPS[0]).ms });
    expect(b.at(-1)!.kind).toBe("end");
    for (const x of b) if (x.kind === "scene") expect(x.ms, x.scene.id).toBeGreaterThanOrEqual(Math.max(ACT + 900, streamMs(x.scene.caption)));
    const draft = (r: Run) => beats(facts, r).find((x) => x.kind === "scene" && x.scene.id === "a-draft")!.ms;
    expect(draft({ ...run, chars: 3000 })).toBeGreaterThan(draft(run));
    const total = b.reduce((n, x) => n + x.ms, 0);
    expect(total).toBeGreaterThan(120_000);
    expect(total).toBeLessThan(300_000);
  });
});
