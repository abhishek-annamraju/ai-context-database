import { afterAll, describe, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { setupStatus } from "@/lib/setup";

afterAll(closePool);

describe("setup check", () => {
  it("passes on a configured deployment and never leaks secrets", async () => {
    const s = await setupStatus();
    expect(s.ok).toBe(true);
    const text = JSON.stringify(s);
    expect(text).not.toContain(process.env.SESSION_SECRET!);
    expect(text).not.toMatch(/ctx:ctx@/);
  });
  it("flags a missing SESSION_SECRET with a fix", async () => {
    const keep = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = "";
    try {
      const s = await setupStatus();
      expect(s.ok).toBe(false);
      expect(s.checks.find((c) => c.id === "session_secret")).toMatchObject({ ok: false });
    } finally {
      process.env.SESSION_SECRET = keep;
    }
  });
});
