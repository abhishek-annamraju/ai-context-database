import { describe, expect, it } from "vitest";
import { PAGES, PRINCIPLES, SHOTS, STOPS, stopHash } from "@/lib/uiFlaws/flaws";

describe("the /show-ui-flaws review", () => {
  it("covers all 8 steps, in order", () => {
    expect([...new Set(PAGES.map((p) => p.step))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(PAGES.map((p) => p.step)).toEqual([...PAGES.map((p) => p.step)].sort((a, b) => a - b));
  });
  it("points every flaw at a box captured on its page", () => {
    for (const p of PAGES) {
      const shot = SHOTS[p.shot];
      expect(shot, p.id).toBeDefined();
      for (const f of p.flaws) {
        const b = shot.targets[f.target];
        expect(b, `${p.id}: ${f.target}`).toBeDefined();
        expect(b.x + b.w).toBeLessThanOrEqual(shot.w);
        expect(b.y + b.h).toBeLessThanOrEqual(shot.h);
      }
    }
  });
  it("gives every page its tests and every flaw a principle, a fix and a severity", () => {
    for (const p of PAGES) {
      expect(p.flaws.length, p.id).toBeGreaterThanOrEqual(2);
      expect(p.squint.length).toBeGreaterThan(20);
      expect(p.fiveSec.length).toBeGreaterThan(10);
      expect(p.declutter.needed).toBeLessThanOrEqual(p.declutter.shown);
      for (const f of p.flaws) {
        expect(PRINCIPLES[f.principle], `${p.id}: ${f.title}`).toBeDefined();
        expect(f.fix.length).toBeGreaterThan(10);
        expect(["high", "medium", "low"]).toContain(f.severity);
      }
    }
  });
  it("has unique ids and links, and no long dashes", () => {
    expect(new Set(PAGES.map((p) => p.id)).size).toBe(PAGES.length);
    expect(new Set(STOPS.map(stopHash)).size).toBe(STOPS.length);
    expect(JSON.stringify([PAGES, PRINCIPLES])).not.toMatch(/[—–]/);
  });
});
