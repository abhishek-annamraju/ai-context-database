import { describe, expect, it } from "vitest";
import { listDomains, loadPack } from "@/lib/content";
import * as I from "@/lib/engine/intent";

const pack = loadPack("drilling");
const packs = listDomains().map(loadPack);
const SEEDS = ["How much downtime did each rig have last month?", "What is our cost per foot by well?", "Which wells are drilling right now?"];

describe("domain packs", () => {
  it("drilling pack has the spec's shape", () => {
    expect(pack.personas.length).toBeGreaterThanOrEqual(3);
    expect(pack.candidate_questions.length).toBeGreaterThanOrEqual(30);
    expect(pack.ambiguous_terms.length).toBeGreaterThanOrEqual(10);
    for (const a of pack.ambiguous_terms) expect(a.options).toHaveLength(2);
  });
  it("every candidate question references known personas and terms", () => {
    const pids = new Set(pack.personas.map((p) => p.id));
    for (const q of pack.candidate_questions) for (const p of q.personas) expect(pids.has(p)).toBe(true);
  });
  it.each([
    [SEEDS, "drilling"],
    [["What is our pull-through rate by loan officer?"], "lending"],
    [["Win rate and bookings by sales rep this fiscal quarter"], "sales"],
  ])("guesses %s -> %s", (seeds, d) => {
    expect(I.guessDomain(seeds as string[], packs)[0].domain).toBe(d);
  });
  it("first guess line uses the pack summary", () => {
    expect(I.firstGuessLine(pack)).toBe("Looks like drilling operations. Your team cares about well status, downtime and cost.");
  });
});

describe("intent session", () => {
  const s0 = I.initIntent(pack, SEEDS);
  it("seeds term and persona scores", () => {
    expect(s0.termScore.downtime).toBeGreaterThan(0);
    expect(s0.termScore["cost per foot"]).toBeGreaterThan(0);
  });
  it("deals a deck of 12 that follows the seeds", () => {
    const d = I.deck(pack, s0);
    expect(d).toHaveLength(12);
    expect(d.slice(0, 4).map((q) => q.id)).toContain("q01");
  });
  it("re-ranks after every swipe and shrinks the deck", () => {
    const d = I.deck(pack, s0);
    const s1 = I.swipe(pack, s0, d[0].id, "no");
    const d1 = I.deck(pack, s1);
    expect(d1).toHaveLength(11);
    expect(d1.map((q) => q.id)).not.toContain(d[0].id);
  });
  it("is immutable", () => {
    I.swipe(pack, s0, "q01", "yes");
    expect(s0.swipes).toEqual({});
  });
  it("keeps edits from 'sort of' swipes", () => {
    const s = I.swipe(pack, s0, "q01", "sort_of", "Downtime by rig per week");
    expect(I.confirmedQuestions(pack, s).find((q) => q.id === "q01")).toMatchObject({ text: "Downtime by rig per week", edited: true });
  });
  it("asks about ambiguous terms the team actually uses", () => {
    expect(I.nextAmbiguity(pack, s0)?.term).toMatch(/downtime|cost per foot|currently drilling/);
    const s = I.pin(pack, s0, "downtime", "unplanned_only");
    expect(I.pendingAmbiguities(pack, s).map((a) => a.term)).not.toContain("downtime");
    expect(I.pinnedDefinitions(pack, s)[0].concept?.key).toBe("term.downtime");
  });
  it("rejects unknown options", () => {
    expect(() => I.pin(pack, s0, "downtime", "nope")).toThrow();
  });
  it("suggests, accepts, merges and adds personas", () => {
    let s = s0;
    for (const q of I.deck(pack, s).slice(0, 5)) s = I.swipe(pack, s, q.id, "yes");
    expect(I.personaLine(pack, s)).toMatch(/^This sounds like/);
    const [a, b] = I.suggestedPersonas(pack, s);
    s = I.decidePersona(s, a.id, "accepted");
    s = I.decidePersona(s, b.id, "accepted");
    s = I.mergePersonas(s, a.id, b.id);
    s = I.addPersona(s, "Rig Superintendent");
    expect(I.acceptedPersonas(pack, s).map((p) => p.name)).toEqual([a.name, "Rig Superintendent"]);
  });
  it("readiness fills as the picture gets clearer", () => {
    let s = s0;
    const r0 = I.readiness(pack, s);
    for (const q of I.deck(pack, s).slice(0, 8)) s = I.swipe(pack, s, q.id, "yes");
    s = I.pin(pack, s, "downtime", "unplanned_only");
    s = I.decidePersona(s, "ops_manager", "accepted");
    expect(I.readiness(pack, s)).toBeGreaterThan(r0);
    expect(I.readiness(pack, s)).toBeLessThanOrEqual(1);
  });
  it("closing line links priorities to what Step 4 looks for", () => {
    const s = I.pin(pack, s0, "report day", "six_am");
    expect(I.closingLine(pack, s)).toMatch(/^Because you care about .* I'll look for .* first\.$/);
  });
  it("intent map marks confirmed, rejected and pinned nodes", () => {
    let s = I.swipe(pack, s0, "q02", "no");
    s = I.pin(pack, s, "downtime", "unplanned_only");
    const m = I.intentMap(pack, s);
    const st = Object.fromEntries(m.nodes.map((n) => [n.id, n.status]));
    expect(st.domain).toBe("confirmed");
    expect(st["q:q02"]).toBe("rejected");
    expect(st["t:downtime"]).toBe("confirmed");
    expect(m.edges.every(([a, b]) => st[a] && st[b])).toBe(true);
  });
  it("profile has every field the spec lists", () => {
    const p = I.profile(pack, I.pin(pack, s0, "downtime", "unplanned_only"));
    for (const k of ["domain", "personas", "confirmed_questions", "pinned_definitions", "priority_terms", "fragment_types"] as const) expect(p[k]).toBeDefined();
    expect(p.confirmed_questions).toHaveLength(3);
  });
});
