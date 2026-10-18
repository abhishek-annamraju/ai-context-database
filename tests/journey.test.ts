import { describe, expect, it } from "vitest";
import { journey, neighbours, stepDone, type Progress } from "@/lib/journey";
import { MOVED, STEPS } from "@/lib/steps";

const blank: Progress = { profile: null, loadedDocs: 0, resolved: 0, pending: 0, queries: 0, up: 0, down: 0, consolidated: false };

describe("journey", () => {
  it("has the nine steps in order, Context database second", () => {
    expect(STEPS.map((s) => s.slug)).toEqual(["intent", "model", "sources", "messiness", "context", "health", "ask", "learn", "launch"]);
    expect(STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("nothing is done before any data arrives", () => {
    expect(journey(null, []).done).toBe(0);
    expect(journey(null, []).next?.slug).toBe("intent");
  });
  it("visiting a page is not doing the work (except the two read-only reports)", () => {
    const j = journey(blank, STEPS.map((s) => s.slug));
    expect(j.steps.filter((s) => s.done).map((s) => s.slug)).toEqual(["sources", "messiness"]);
  });
  it("each step completes on its real action", () => {
    expect(stepDone("intent", { ...blank, profile: { readiness: 0.4 } }, [])).toBe(true);
    expect(stepDone("model", blank, ["model"])).toBe(false);
    expect(stepDone("model", { ...blank, modelApproved: true }, [])).toBe(true);
    expect(stepDone("context", { ...blank, loadedDocs: 3 }, [])).toBe(true);
    expect(stepDone("health", { ...blank, resolved: 1 }, [])).toBe(true);
    expect(stepDone("ask", { ...blank, queries: 1 }, [])).toBe(false);
    expect(stepDone("ask", { ...blank, queries: 1 }, ["ask"])).toBe(true);
    expect(stepDone("learn", { ...blank, down: 1 }, [])).toBe(false);
    expect(stepDone("learn", { ...blank, down: 1, consolidated: true }, [])).toBe(true);
    expect(stepDone("launch", { ...blank, launched: true }, [])).toBe(true);
  });
  it("next is the first unfinished step, and null when all are done", () => {
    expect(journey({ ...blank, profile: { readiness: 1 } }, []).next?.slug).toBe("model");
    const full: Progress = { profile: { readiness: 1 }, loadedDocs: 9, resolved: 1, pending: 0, queries: 3, up: 1, down: 0, consolidated: true, modelApproved: true, launched: true };
    const j = journey(full, ["sources", "messiness", "ask"]);
    expect(j.done).toBe(9);
    expect(j.next).toBeNull();
  });
  it("neighbours, and old step addresses map to tabs of the merged steps", () => {
    expect(neighbours("intent").prev).toBeNull();
    expect(neighbours("intent").next?.slug).toBe("model");
    expect(neighbours("model").next?.slug).toBe("sources");
    expect(neighbours("launch").next).toBeNull();
    expect(MOVED).toEqual({ "/steps/retrieval": "/steps/ask?tab=retrieval", "/steps/answer": "/steps/ask?tab=answer", "/steps/learning": "/steps/learn?tab=feedback", "/steps/memory": "/steps/learn?tab=memory" });
  });
});
