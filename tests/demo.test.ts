import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHAPTERS, SHOTS, beats, chapterHash, wordCount } from "@/lib/demo/script";
import { STEPS } from "@/lib/steps";

describe("the /demo walkthrough", () => {
  it("has a chapter for the Overview and every step, in journey order, each with a hash", () => {
    expect(CHAPTERS.map((c) => c.key)).toEqual(["overview", ...STEPS.map((s) => s.slug)]);
    expect(CHAPTERS.map((c) => chapterHash(c.key))).toEqual(["overview", ...STEPS.map((s) => `step-${s.n}`)]);
  });
  it("every scene points at a captured screen and at a target captured on it", () => {
    for (const c of CHAPTERS) {
      expect(c.scenes.length, c.key).toBeGreaterThan(0);
      expect(c.features.length, c.key).toBeGreaterThanOrEqual(2);
      expect(c.benefits.length, c.key).toBeGreaterThanOrEqual(2);
      // Kept minimal: a handful of moments per page, chips of a few words.
      expect(c.scenes.length, c.key).toBeLessThanOrEqual(4);
      for (const t of [...c.features, ...c.benefits]) expect(wordCount(t), t).toBeLessThanOrEqual(7);
      expect(c.here.length, c.key).toBeGreaterThan(10);
      for (const s of c.scenes) {
        const shot = SHOTS[s.shot];
        expect(shot, `${c.key}: ${s.shot}`).toBeDefined();
        expect(existsSync(path.join("public", shot.src)), shot.src).toBe(true);
        if (s.target) expect(shot.targets[s.target], `${s.shot}.${s.target}`).toBeDefined();
        if (s.action === "type") expect(s.text, s.caption).toBeTruthy();
        expect(wordCount(s.caption), s.caption).toBeLessThanOrEqual(8);
      }
    }
  });
  it("plays as one short timeline: a title, its scenes and a summary per chapter, then the end", () => {
    const b = beats();
    const ms = b.reduce((a, x) => a + x.ms, 0);
    expect(ms).toBeGreaterThan(90_000);
    expect(ms).toBeLessThan(5 * 60_000);
    expect(b.filter((x) => x.kind === "title")).toHaveLength(CHAPTERS.length);
    expect(b.filter((x) => x.kind === "summary")).toHaveLength(CHAPTERS.length);
    expect(b.at(-1)?.kind).toBe("end");
  });
});
