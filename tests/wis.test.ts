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
