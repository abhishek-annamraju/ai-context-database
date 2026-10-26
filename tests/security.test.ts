import { afterAll, describe, expect, it } from "vitest";
import { closePool, q } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { signSession, verifySession } from "@/lib/auth/token";
import { scrub } from "@/lib/privacy/scrub";
import { assertWithinLimit, estimateCost, limitUsd, recordUsage, SpendLimitError, spentUsd } from "@/lib/usage";
import { newUser } from "./helpers";

afterAll(closePool);

describe("privacy scrub", () => {
  it.each([
    ["mail jane.doe@ridgeline.com today", "[email]"],
    ["call +1 (713) 555-0142 now", "[phone]"],
    ["my number is +91 98200 41234.", "[phone]"],
    ["Owner: Drilling Engineering (J. Okafor)", "[person]"],
    ["> **sam.ortiz** 09:14 — anyone", "[person]"],
    ["ping @priya.n", "[person]"],
    ["server 10.1.2.3", "[ip]"],
    ["card 4111 1111 1111 1111", "[card]"],
  ])("%s", (input, token) => {
    expect(scrub(input).text).toContain(token);
  });
  it("leaves business identifiers alone", () => {
    const t = "R-07 W-001-MB wellbores.target_depth md_end 3.28084 2024-07-01 06:00–06:00 'Eagle North'";
    expect(scrub(t).text).toBe(t);
  });
  it("counts redactions", () => {
    expect(scrub("a@b.co and c@d.io").redactions.email).toBe(2);
  });
});

describe("session tokens", () => {
  it("round-trips", async () => {
    const t = await signSession({ uid: "u1", role: "member" });
    expect(await verifySession(t)).toMatchObject({ uid: "u1", role: "member" });
  });
  it("rejects tampering", async () => {
    const t = await signSession({ uid: "u1", role: "member" });
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ uid: "u1", role: "admin", exp: 9e9 })).toString("base64url");
    expect(await verifySession(`${forged}.${sig}`)).toBeNull();
    expect(await verifySession(`${body}.${sig[0] === "x" ? "y" : "x"}${sig.slice(1)}`)).toBeNull();
    expect(await verifySession("garbage")).toBeNull();
    expect(await verifySession(undefined)).toBeNull();
  });
  it("expires", async () => {
    expect(await verifySession(await signSession({ uid: "u", role: "guest" }, -1))).toBeNull();
  });
});

describe("passwords", () => {
  it("hash and verify", () => {
    const h = hashPassword("correct horse");
    expect(verifyPassword("correct horse", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
    expect(verifyPassword("x", null)).toBe(false);
    expect(hashPassword("a")).not.toBe(hashPassword("a"));
  });
});

describe("usage and spending limits (real Postgres)", () => {
  it("estimates cost including cache tokens", () => {
    expect(estimateCost("claude-opus-5-5", { input_tokens: 1e6, output_tokens: 0 })).toBeCloseTo(4);
    expect(estimateCost("claude-opus-5-5", { input_tokens: 0, output_tokens: 1e6 })).toBeCloseTo(20);
    expect(estimateCost("claude-opus-5-5", { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 1e6 })).toBeCloseTo(0.2);
  });
  it("records usage and enforces the per-person limit", async () => {
    const uid = await newUser("guest");
    expect(await limitUsd(uid)).toBe(0.5);
    await assertWithinLimit(uid);
    await recordUsage({ userId: uid, provider: "anthropic", model: "claude-opus-5-5", purpose: "test", costUsd: 0.6 });
    expect(await spentUsd(uid)).toBeCloseTo(0.6);
    await expect(assertWithinLimit(uid)).rejects.toBeInstanceOf(SpendLimitError);
    await q("UPDATE users SET limit_usd = 1 WHERE id = $1", [uid]);
    await assertWithinLimit(uid);
  });
  it("caps all guests together per day", async () => {
    const a = await newUser("guest"), b = await newUser("guest");
    process.env.GUEST_DAILY_TOTAL_USD = "0.7";
    try {
      await recordUsage({ userId: a, provider: "anthropic", model: "claude-opus-5-5", purpose: "test", costUsd: 0.4 });
      await recordUsage({ userId: b, provider: "anthropic", model: "claude-opus-5-5", purpose: "test", costUsd: 0.4 });
      // b is under its own $0.50 limit, but guests together are over the cap
      await expect(assertWithinLimit(b)).rejects.toBeInstanceOf(SpendLimitError);
    } finally {
      delete process.env.GUEST_DAILY_TOTAL_USD;
    }
  });
  it("members get a bigger default limit", async () => {
    expect(await limitUsd(await newUser("member"))).toBe(5);
  });
});
