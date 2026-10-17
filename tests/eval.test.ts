import { afterAll, describe, expect, it } from "vitest";
import { closePool, runReadOnly } from "@/lib/db";
import { loadQuestions } from "@/lib/content";
import { evaluate, goldPredictor, naivePredictor, normalize, sameResult, summarize } from "@/lib/eval";

afterAll(closePool);

describe("eval set", () => {
  const qs = loadQuestions();
  it("has 40+ questions with unique ids and valid fields", () => {
    expect(qs.length).toBeGreaterThanOrEqual(40);
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    for (const q of qs) {
      expect(["easy", "medium", "hard"]).toContain(q.difficulty);
      expect(q.persona).toBeTruthy();
      expect(q.gold_sql === null).toBe(!q.answerable);
    }
  });
  it("includes unanswerable questions with suggestions", () => {
    const un = qs.filter((q) => !q.answerable);
    expect(un.length).toBeGreaterThanOrEqual(3);
    for (const q of un) expect(q.did_you_mean?.length).toBeGreaterThan(0);
  });
  it("gold SQL scores 100%", async () => {
    const r = await evaluate(goldPredictor);
    expect(r.accuracy).toBe(1);
    expect(r.unanswerable_guessed).toBe(0);
  });
  it("schema-only reference stays low", async () => {
    const r = await evaluate(naivePredictor);
    expect(r.accuracy).toBeLessThan(0.4);
    expect(r.unanswerable_abstained).toBe(0);
  });
  for (const q of qs.filter((x) => x.answerable)) {
    it(`${q.id}: schema-only answer differs from gold exactly when documents are needed`, async () => {
      const same = sameResult((await runReadOnly(q.naive_sql!)).rows, (await runReadOnly(q.gold_sql!)).rows);
      expect(same).toBe(q.needs_docs.length === 0);
      expect((await runReadOnly(q.gold_sql!)).rows.length).toBeGreaterThan(0);
    });
  }
});

describe("result comparison", () => {
  it("ignores row order and tiny float noise", () => {
    expect(normalize([[1, 2.0000001], ["a", null]])).toEqual(normalize([["a", null], [1, 2]]));
  });
  it("treats numeric strings like numbers", () => {
    expect(sameResult([["3.10"]], [[3.1]])).toBe(true);
  });
  it("detects different multiplicity", () => {
    expect(sameResult([[1], [1]], [[1]])).toBe(false);
  });
  it("summarize counts abstentions on unanswerable questions", () => {
    const s = summarize([
      { id: "a", answerable: true, needs_docs: [], difficulty: "easy", sql: "x", abstained: false, correct: true },
      { id: "b", answerable: false, needs_docs: [], difficulty: "easy", sql: null, abstained: true, correct: true },
      { id: "c", answerable: false, needs_docs: [], difficulty: "easy", sql: "y", abstained: false, correct: false },
    ]);
    expect(s.accuracy).toBe(1);
    expect(s.unanswerable_abstained).toBe(1);
    expect(s.unanswerable_guessed).toBe(1);
  });
});
