import { describe, expect, it } from "vitest";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";

const words = (t: string) => t.split(/\s+/).filter((x) => /\w/.test(x)).length;

describe("why each step exists", () => {
  it("the Overview and every step have a short, visual why: headline, three things it does, and a versus", () => {
    expect(Object.keys(STEP_WHY).sort()).toEqual(["overview", ...STEPS.map((s) => s.slug)].sort());
    for (const [k, w] of Object.entries(STEP_WHY)) {
      // Visual first: a few words each, never paragraphs.
      expect(words(w.headline), k).toBeLessThanOrEqual(6);
      expect(words(w.tagline), k).toBeLessThanOrEqual(9);
      expect(w.chips, k).toHaveLength(3);
      for (const [icon, label] of w.chips) expect(icon && words(label) <= 3, `${k} ${label}`).toBe(true);
      for (const v of Object.values(w.vs)) expect(words(v), `${k} ${v}`).toBeLessThanOrEqual(4);
    }
  });
});
