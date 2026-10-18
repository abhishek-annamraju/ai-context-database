import { describe, expect, it } from "vitest";
import { journey, neighbours, stepDone, type Progress } from "@/lib/journey";

const blank: Progress = { profile: null, loadedDocs: 0, resolved: 0, pending: 0, queries: 0, up: 0, down: 0, consolidated: false };

describe("journey", () => {
  it("nothing is done before any data arrives", () => {
    expect(journey(null, []).done).toBe(0);
    expect(journey(null, []).next?.slug).toBe("intent");
  });
  it("visiting a page is not doing the work (except the two read-only reports)", () => {
    const all = ["intent", "sources", "messiness", "context", "health", "retrieval", "answer", "learning", "memory"];
    const j = journey(blank, all);
    expect(j.steps.filter((s) => s.done).map((s) => s.slug)).toEqual(["sources", "messiness"]);
  });
  it("each step completes on its real action", () => {
    expect(stepDone("intent", { ...blank, profile: { readiness: 0.4 } }, [])).toBe(true);
    expect(stepDone("context", { ...blank, loadedDocs: 3 }, [])).toBe(true);
    expect(stepDone("health", { ...blank, resolved: 1 }, [])).toBe(true);
    expect(stepDone("retrieval", { ...blank, queries: 1 }, [])).toBe(false);
    expect(stepDone("retrieval", { ...blank, queries: 1 }, ["retrieval"])).toBe(true);
    expect(stepDone("learning", { ...blank, down: 1 }, [])).toBe(true);
    expect(stepDone("memory", { ...blank, consolidated: true }, [])).toBe(true);
  });
  it("next is the first unfinished step, and null when all are done", () => {
    expect(journey({ ...blank, profile: { readiness: 1 } }, []).next?.slug).toBe("sources");
    const full: Progress = { profile: { readiness: 1 }, loadedDocs: 9, resolved: 1, pending: 0, queries: 3, up: 1, down: 0, consolidated: true };
    const j = journey(full, ["sources", "messiness", "retrieval", "answer"]);
    expect(j.done).toBe(9);
    expect(j.next).toBeNull();
  });
  it("neighbours", () => {
    expect(neighbours("intent").prev).toBeNull();
    expect(neighbours("intent").next?.slug).toBe("sources");
    expect(neighbours("memory").next).toBeNull();
  });
});
