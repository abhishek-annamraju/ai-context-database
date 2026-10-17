import { afterAll, describe, expect, it } from "vitest";
import { closePool, q, runReadOnly } from "@/lib/db";
import { loadRules } from "@/lib/content";
import { build, simulate, wellPlanDoc } from "@/lib/sim/generator";
import { METRIC_RIGS, MOB_INCLUDED_CONTRACTORS } from "@/lib/sim/traps";
import { Rng } from "@/lib/sim/rng";

afterAll(closePool);

describe("rng", () => {
  it("is deterministic per seed", () => {
    const a = new Rng(7), b = new Rng(7);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
  it("draws in range", () => {
    const r = new Rng(1);
    for (let i = 0; i < 500; i++) {
      const u = r.uniform(2, 3);
      expect(u).toBeGreaterThanOrEqual(2);
      expect(u).toBeLessThan(3);
      expect(r.int(0, 4)).toBeLessThan(4);
      expect(r.gamma(2, 1)).toBeGreaterThan(0);
      expect(r.poisson(0.5)).toBeGreaterThanOrEqual(0);
    }
  });
  it("weighted choice follows weights", () => {
    const r = new Rng(3);
    let a = 0;
    for (let i = 0; i < 2000; i++) if (r.weighted([["a", 0.8], ["b", 0.2]] as const) === "a") a++;
    expect(a / 2000).toBeGreaterThan(0.72);
    expect(a / 2000).toBeLessThan(0.88);
  });
});

describe("generator", () => {
  it("is deterministic", () => {
    expect(JSON.stringify(simulate())).toEqual(JSON.stringify(simulate()));
  });
  it("hits the spec's sizes", () => {
    const { frames } = build();
    expect(frames.wells.length).toBeGreaterThanOrEqual(40);
    expect(frames.wells.length).toBeLessThanOrEqual(60);
    expect(frames.rigs.length).toBeGreaterThanOrEqual(10);
    expect(frames.events.length).toBeGreaterThanOrEqual(1000);
    expect(frames.events.length).toBeLessThanOrEqual(3000);
    expect(frames.sensor_readings.length).toBeGreaterThanOrEqual(50_000);
    expect(frames.sensor_readings.length).toBeLessThanOrEqual(200_000);
    expect(new Set(frames.wells.map((w) => w.country)).size).toBe(4);
  });
  it("well plan doc lists every wellbore", () => {
    const { frames } = build();
    const doc = wellPlanDoc(frames);
    for (const b of frames.wellbores) expect(doc).toContain(`| ${b.wellbore_id} |`);
  });
  it("manifest records every trap", () => {
    const { manifest } = build();
    expect(manifest.duplicatedRows).toBeGreaterThan(20);
    expect(manifest.metricRows).toBeGreaterThan(300);
    expect(manifest.invalidatedWellbores).toHaveLength(6);
    expect(manifest.correctedWellbores).toHaveLength(6);
    expect(manifest.renamedWells.length).toBeGreaterThan(0);
    expect(manifest.staleDrillingWells).toHaveLength(5);
    expect(manifest.eventsBefore0600).toBeGreaterThan(50);
  });
});

describe("planted traps in Postgres", () => {
  for (const r of loadRules()) {
    it(`trap ${r.id}: ${r.name} is detectable`, async () => {
      const { rows } = await runReadOnly(r.detect_sql);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows[0][0]).toBeTruthy();
    });
  }
  it("metric rigs are exactly the documented ones", async () => {
    const rows = await q<{ rig_id: string }>("SELECT rig_id FROM ridgeline.daily_reports GROUP BY rig_id HAVING MAX(md_end) < 7000 ORDER BY 1");
    expect(rows.map((r) => r.rig_id)).toEqual([...METRIC_RIGS]);
  });
  it("duplicates exist only for R-07 in March", async () => {
    const rows = await q("SELECT DISTINCT rig_id, EXTRACT(MONTH FROM report_date)::int m FROM ridgeline.daily_reports GROUP BY rig_id, report_date HAVING COUNT(*) > 1");
    expect(rows).toEqual([{ rig_id: "R-07", m: 3 }]);
  });
  it("mobilisation is folded into cost only for the documented contractors", async () => {
    const rows = await q<{ contractor: string }>("SELECT DISTINCT contractor FROM ridgeline.jobs WHERE cost_usd - mobilisation_usd < 0");
    for (const r of rows) expect(MOB_INCLUDED_CONTRACTORS).not.toContain(r.contractor);
  });
  it("Eagle North and EN-Block never overlap in time", async () => {
    const [r] = await q<{ a: string; b: string }>("SELECT (SELECT MAX(spud_date) FROM ridgeline.wells WHERE field = 'Eagle North')::text a, (SELECT MIN(spud_date) FROM ridgeline.wells WHERE field = 'EN-Block')::text b");
    expect(r.a < r.b).toBe(true);
  });
});
