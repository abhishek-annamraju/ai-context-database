import { describe, expect, it } from "vitest";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";

const words = (t: string) => t.split(/\s+/).filter((x) => /\w/.test(x)).length;

describe("why each step exists", () => {
  it("the Overview and every step have a badge, a headline, three things it does and a comparison", () => {
    expect(Object.keys(STEP_WHY).sort()).toEqual(["overview", ...STEPS.map((s) => s.slug)].sort());
    for (const [k, w] of Object.entries(STEP_WHY)) {
      // Exactly four parts: a badge, a headline, three things it does, and the comparison.
      expect(w.badge && w.headline, k).toBeTruthy();
      expect(words(w.headline), k).toBeLessThanOrEqual(9);
      expect(w.does, k).toHaveLength(3);
      for (const [icon, label] of w.does) expect(!!icon && words(label) <= 7, `${k} ${label}`).toBe(true);
      expect(w.rag.length && w.here.length, k).toBeTruthy();
    }
  });
});
