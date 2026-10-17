import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { loadCatalog, type Catalog } from "@/lib/engine/catalog";
import { buildVariants, learnables, matchesHint, parseHint, propose, scoreVariants } from "@/lib/engine/learn";
import { retrieve } from "@/lib/engine/retrieve";
import { route } from "@/lib/engine/router";
import { consolidate, DOWN, FRONT_OF_MIND_BUDGET, tierFor, UP } from "@/lib/engine/tiers";
import type { Fragment } from "@/lib/engine/types";
import { ALL, RESOLVED, memFor } from "./helpers";

let cat: Catalog;
beforeAll(async () => {
  cat = await loadCatalog();
});
afterAll(closePool);

describe("hints", () => {
  it.each([
    ["should be about 336 rows", { rows: 336 }],
    ["range 1,500–2,000", { min: 1500, max: 2000 }],
    ["about 4,512.5", { value: 4512.5 }],
    ["should be 12 rows, values 150–300", { rows: 12, min: 150, max: 300 }],
  ])("%s", (t, expected) => {
    expect(parseHint(t)).toMatchObject(expected);
  });
  it("matches rows and ranges", () => {
    expect(matchesHint([[1], [2]], { rows: 2, text: "" })).toBe(true);
    expect(matchesHint([[100], [300]], { rows: 2, min: 100, max: 300, text: "" })).toBe(true);
    expect(matchesHint([[100], [340]], { rows: 2, min: 100, max: 300, text: "" })).toBe(false);
    expect(matchesHint([[99.5]], { value: 100, text: "" })).toBe(true);
  });
});

describe("learning from a correction", () => {
  it("offers the domain pack's alternative meanings as learnable variants", () => {
    const keys = learnables().map((l) => l.key);
    for (const k of ["term.downtime", "rule.report_day", "rule.depth_tolerance", "rule.sensor_latest"]) expect(keys).toContain(k);
  });
  it("finds the variant that matches and proposes a learned rule", async () => {
    const mem = memFor(ALL, [RESOLVED]);
    const q = "Which wellbores have not yet reached their planned total depth?";
    const r = retrieve(q, mem, route(q));
    const lit = r.lit.map((l) => mem.fragments.find((f) => f.id === l.id)!);
    const variants = await scoreVariants(buildVariants(q, lit, mem, cat, null), parseHint("should be 8 rows"));
    expect(variants.length).toBeGreaterThanOrEqual(3);
    expect(variants.length).toBeLessThanOrEqual(8);
    const p = propose(q, variants, mem, null, "w");
    expect(p.kind).toBe("learned_rule");
    expect(p.fragment?.key).toBe("rule.depth_tolerance");
    expect(p.fragment?.status).toBe("pending");
  });
  it("updates an existing learned rule as a new version", async () => {
    const mem = memFor(ALL, [RESOLVED]);
    mem.fragments.push({ ...mem.fragments[0], id: "w:learned:rule-depth-tolerance", key: "rule.depth_tolerance", type: "learned_rule", payload: { ft: 10 }, version: 2 } as Fragment);
    const q = "Which wellbores have not yet reached their planned total depth?";
    const lit = retrieve(q, mem, route(q)).lit.map((l) => mem.fragments.find((f) => f.id === l.id)!).filter((f) => f.key !== "rule.depth_tolerance");
    const variants = await scoreVariants(buildVariants(q, lit, mem, cat, null), parseHint("should be 8 rows"));
    const p = propose(q, variants, mem, null, "w");
    expect(p.kind).toBe("update");
    expect(p.fragment?.version).toBe(3);
  });
  it("branches a definition when another scope fits the hint", async () => {
    const mem = memFor(["finance_memo", "ops_memo", "glossary"]);
    const q = "What is the cost per foot of wellbore W-001-MB?";
    const lit = retrieve(q, mem, route(q)).lit.map((l) => mem.fragments.find((f) => f.id === l.id)!);
    const opsSql = buildVariants(q, lit, mem, cat, "ops_manager")[0];
    const opsVal = (await scoreVariants([opsSql], { rows: 1, text: "" }))[0].rows![0][0] as number;
    const variants = await scoreVariants(buildVariants(q, lit, mem, cat, "finance_analyst"), parseHint(`about ${opsVal}`));
    const p = propose(q, variants, mem, "ops_manager", "w");
    expect(p.kind).toBe("branch");
    expect(p.fragment?.scope).toBe("ops_manager");
    expect(p.links[0].kind).toBe("branch_of");
  });
  it("says so when nothing matches", async () => {
    const mem = memFor(ALL, [RESOLVED]);
    const q = "How many rigs does Ridgeline operate?";
    const variants = await scoreVariants(buildVariants(q, [], mem, cat, null), parseHint("about 99"));
    expect(propose(q, variants, mem, null, "w").kind).toBe("none");
  });
});

describe("tiers", () => {
  it("maps two strengths to four tiers", () => {
    expect(tierFor("on_probation", 0.9, 0.9)).toBe("front_of_mind");
    expect(tierFor("on_probation", 0.9, 0.1)).toBe("dormant");
    expect(tierFor("archived", 0.1, 0.9)).toBe("on_probation");
    expect(tierFor("on_probation", 0.1, 0.1)).toBe("archived");
  });
  it("uses separate up and down thresholds", () => {
    const mid = (UP + DOWN) / 2;
    expect(tierFor("front_of_mind", mid, mid)).toBe("front_of_mind");
    expect(tierFor("archived", mid, mid)).toBe("archived");
  });
  it("established grows with verified use; fresh fades with time", () => {
    const f = memFor(["npt_manual"]).fragments[0];
    const [a] = consolidate([f], new Map([[f.id, { correctUses: 0, wrongUses: 0, approved: false, daysSinceUse: 1 }]]));
    const [b] = consolidate([f], new Map([[f.id, { correctUses: 6, wrongUses: 0, approved: true, daysSinceUse: 1 }]]));
    const [c] = consolidate([f], new Map([[f.id, { correctUses: 6, wrongUses: 0, approved: true, daysSinceUse: 60 }]]));
    expect(b.established).toBeGreaterThan(a.established);
    expect(c.fresh).toBeLessThan(b.fresh);
  });
  it("keeps front of mind within its budget", () => {
    const fs = memFor(ALL).fragments.map((f) => ({ ...f, use_count: 10 }));
    const sig = new Map(fs.map((f) => [f.id, { correctUses: 10, wrongUses: 0, approved: true, daysSinceUse: 0 }]));
    expect(consolidate(fs, sig).filter((r) => r.tier === "front_of_mind").length).toBeLessThanOrEqual(FRONT_OF_MIND_BUDGET);
  });
});
