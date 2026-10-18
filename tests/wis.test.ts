/** Wis: every emotion has a face, the offline brain reads the room, and data questions go through the answer engine. */
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { EMOTIONS, emotionImage, looksLikeDataQuestion, wisFromAnswer, wisOffline } from "@/lib/wis";
import { wisChat } from "@/lib/wisAgent";
import { newUser } from "./helpers";

afterAll(closePool);

const ctx = { page: "/steps/health", company: "Ridgeline Energy", examples: ["How many hours of downtime did the fleet have in total?"] };
const face = (text: string, page = ctx.page) => wisOffline(text, { ...ctx, page }).reply.emotion;

describe("Wis offline", () => {
  it("has an image for every emotion", () => {
    expect(EMOTIONS).toHaveLength(32);
    for (const e of EMOTIONS) expect(existsSync(path.join("public", emotionImage(e))), e).toBe(true);
  });
  it("matches its face to the conversation", () => {
    expect(face("hi there")).toBe("happy");
    expect(face("thanks!")).toBe("delighted");
    expect(face("tell me a joke")).toBe("laughing");
    expect(face("this is broken and I'm stuck")).toBe("empathetic");
    expect(face("what should I do here?")).toBe("explaining");
    expect(face("what's next?")).toBe("pointing");
    expect(face("bye")).toBe("sleepy");
    expect(face("what happens in Retrieval?")).toBe("presenting");
    expect(face("asdf qwerty")).toMatch(/curious|considering/);
  });
  it("explains the page it's on and links the next step", () => {
    const r = wisOffline("what's next?", ctx).reply;
    expect(r.text).toContain("Step 6");
    expect(r.link?.href).toBe("/steps/retrieval");
    expect(wisOffline("what should I do here?", ctx).reply.text).toContain("conflict");
  });
  it("tells data questions from questions about the app", () => {
    expect(looksLikeDataQuestion("How many hours of downtime did the fleet have in total?")).toBe(true);
    expect(looksLikeDataQuestion("Which wells are stuck in drilling?")).toBe(true);
    expect(looksLikeDataQuestion("What happens in step 4?")).toBe(false);
    expect(looksLikeDataQuestion("what should I do here")).toBe(false);
    expect(wisOffline("Which wells are stuck in drilling?", ctx).dataQuestion).toBe("Which wells are stuck in drilling?");
  });
  it("shows how an answer went", () => {
    const base = { summary: "3 wells", sql: "select 1", columns: ["n"], rows: [[3]] };
    expect(wisFromAnswer({ ...base, status: "answered" }).reply.emotion).toBe("found_something");
    expect(wisFromAnswer({ ...base, status: "answered", rows: [] }).reply.emotion).toBe("skeptical");
    expect(wisFromAnswer({ ...base, status: "abstained", abstain: { reason: "x", did_you_mean: [], conflict: {} } }).reply.emotion).toBe("concerned");
    expect(wisFromAnswer({ ...base, status: "abstained", abstain: { reason: "x", did_you_mean: ["a"] } }).reply.emotion).toBe("uncertain");
    expect(wisFromAnswer({ ...base, status: "answered", error: "boom" }).reply.emotion).toBe("oops");
  });
});

describe("Wis chat service", () => {
  it("answers a data question with the answer engine, in two messages", async () => {
    const uid = await newUser("member");
    const r = await wisChat(uid, [{ role: "user", text: "How many hours of downtime did the fleet have in total?" }], "/steps/answer");
    expect(r.messages).toHaveLength(2);
    expect(r.messages[0].emotion).toBe("investigating");
    expect(["found_something", "uncertain", "concerned", "skeptical"]).toContain(r.messages[1].emotion);
    const hi = await wisChat(uid, [{ role: "user", text: "hello" }], "/");
    expect(hi.messages).toHaveLength(1);
    expect(hi.messages[0].text).toContain("Ridgeline Energy");
  });
});

describe("Wis refines the Step 1 profile", async () => {
  const { loadPack } = await import("@/lib/content");
  const I = await import("@/lib/engine/intent");
  const { applyActions, refineOffline, refineSuggestions } = await import("@/lib/wisRefine");
  const { wisRefine } = await import("@/lib/wisAgent");
  const pack = loadPack("drilling");
  let st = I.setSubdomains(pack, I.initIntent(pack, []), ["drilling_performance"]);
  st = I.leaveOpen(st, "downtime");
  const run = (text: string, s = st) => {
    const r = refineOffline(text, pack, s)!;
    return { ...r, ...applyActions(pack, s, r.actions) };
  };

  it("adds and removes questions", () => {
    const a = run("Add question: Which rigs had the most stuck pipe last quarter?");
    expect(a.done).toHaveLength(1);
    expect(I.confirmedQuestions(pack, a.state).map((q) => q.text)).toContain("Which rigs had the most stuck pipe last quarter?");
    const b = run("remove the stuck pipe question", a.state);
    expect(b.actions[0].type).toBe("remove_question");
    expect(I.confirmedQuestions(pack, b.state)).toHaveLength(0);
  });
  it("adds and drops focus areas", () => {
    const a = run("Add area: Maintenance & downtime");
    expect(a.state.subdomains).toEqual(["drilling_performance", "maintenance_downtime"]);
    expect(run("drop drilling performance", a.state).state.subdomains).toEqual(["maintenance_downtime"]);
  });
  it("pins what a term means, and asks when it can't tell", () => {
    const a = run("Downtime means only unplanned breakdowns");
    expect(a.state.pinned.downtime).toBe("unplanned_only");
    expect(a.state.unresolved).toEqual([]);
    expect(run("downtime should include planned maintenance and waiting").state.pinned.downtime).toBe("all_npt");
    const ask = refineOffline("what is downtime here?", pack, st)!;
    expect(ask.actions).toEqual([]);
    expect(ask.emotion).toBe("considering");
    expect(ask.suggestions.length).toBeGreaterThan(1);
  });
  it("adds a role and reviews what's missing", () => {
    const a = run("add role: Drilling superintendent");
    expect(I.acceptedPersonas(pack, a.state).map((p) => p.name)).toContain("Drilling superintendent");
    const r = refineOffline("what's missing?", pack, st)!;
    expect(r.emotion).toBe("analyzing");
    expect(r.suggestions).toEqual(refineSuggestions(pack, st));
    expect(r.suggestions[0]).toMatch(/^Downtime means/);
  });
  it("skips edits that don't fit the pack", () => {
    const r = applyActions(pack, st, [{ type: "pin", term: "downtime", option: "nope" }, { type: "add_area", id: "nope" }, { type: "remove_question", text: "not there" }]);
    expect(r.done).toEqual([]);
    expect(r.state).toBe(st);
  });
  it("the service returns the edit and a matching face; data questions become an offer to add them", async () => {
    const uid = await newUser("member");
    const r = await wisRefine(uid, [{ role: "user", text: "Downtime means only unplanned breakdowns" }], st);
    expect(r.actions).toEqual([{ type: "pin", term: "downtime", option: "unplanned_only" }]);
    expect(r.messages[0].emotion).toBe("understanding");
    expect(r.messages[0].text).toContain("✓ Set downtime");
    const q = await wisRefine(uid, [{ role: "user", text: "How many wells are drilling right now?" }], st);
    expect(q.actions).toEqual([]);
    expect(q.suggestions[0]).toBe("Add question: How many wells are drilling right now?");
  });
});
