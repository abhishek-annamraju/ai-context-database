import { describe, expect, it } from "vitest";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";

describe("why each step exists", () => {
  it("the Overview and every step explain their need, what they do and how they compare", () => {
    expect(Object.keys(STEP_WHY).sort()).toEqual(["overview", ...STEPS.map((s) => s.slug)].sort());
    for (const [k, w] of Object.entries(STEP_WHY)) {
      expect(w.need.length, k).toBeGreaterThan(40);
      expect(w.does.length, k).toBeGreaterThanOrEqual(3);
      for (const c of Object.values(w.compare)) expect(c.length, k).toBeGreaterThan(30);
      expect(w.example.length, k).toBeGreaterThan(20);
    }
  });
});
