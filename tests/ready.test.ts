import { describe, expect, it } from "vitest";
import { contextReadiness, type ReadyInput } from "@/lib/engine/ready";

const base: ReadyInput = {
  questions: { total: 4, covered: 4 }, modelBlockers: 0, approved: true,
  issues: [{ severity: "high", resolved: true }, { severity: "low", resolved: true }],
  conflicts: { open: 0, settled: 1 }, tables: { total: 5, explained: 5 }, knowledge: { active: 10, flagged: 0 }, extracted: true,
};

describe("context database readiness", () => {
  it("everything in place is 100 and ready, with nothing left to do", () => {
    const r = contextReadiness(base);
    expect(r.score).toBe(100);
    expect(r.level).toBe("ready");
    expect(r.next).toEqual([]);
    expect(r.parts.reduce((a, p) => a + p.weight, 0)).toBe(100);
  });
  it("an open conflict or an unresolved high-severity issue keeps it from being called ready", () => {
    const r = contextReadiness({ ...base, conflicts: { open: 1, settled: 9 } });
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.level).toBe("almost");
    expect(r.blockers[0]).toMatch(/1 conflicting definition still open/);
    expect(contextReadiness({ ...base, issues: [{ severity: "high", resolved: false }, ...Array(20).fill({ severity: "low", resolved: true })] }).level).not.toBe("ready");
  });
  it("issues count by severity, and the biggest gap comes first", () => {
    const r = contextReadiness({ ...base, issues: [{ severity: "high", resolved: false }, { severity: "low", resolved: true }], questions: { total: 4, covered: 3 } });
    expect(r.parts.find((p) => p.id === "issues")!.score).toBeCloseTo(0.25);
    expect(r.next.map((p) => p.id)).toEqual(["issues", "questions"]);
    expect(r.next[0].action.tab).toBe("resolve");
  });
  it("before extraction or Step 1 questions it is not ready", () => {
    const r = contextReadiness({ ...base, extracted: false, questions: { total: 0, covered: 0 }, knowledge: { active: 0, flagged: 0 }, approved: false });
    expect(r.level).toBe("not_ready");
    expect(r.blockers).toContain("nothing extracted yet");
  });
});
