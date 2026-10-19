import { afterAll, describe, expect, it } from "vitest";
import { closePool, q } from "@/lib/db";
import { cookieGrants, device, keyMatches, keyToken, recordVisit, visitorFrom, visitorsView } from "@/lib/visits";
import { newUser } from "./helpers";

afterAll(closePool);

describe("visitors", () => {
  it("reads the visitor's IP and location from the host's headers", () => {
    const v = visitorFrom(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "x-vercel-ip-country": "IN", "x-vercel-ip-city": "Bengaluru%20Urban", "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605 Chrome/126.0 Safari/537" }));
    expect(v).toMatchObject({ ip: "203.0.113.7", country: "IN", city: "Bengaluru Urban" });
    expect(visitorFrom(new Headers({ "x-real-ip": "198.51.100.2", "x-forwarded-for": "1.1.1.1" })).ip).toBe("198.51.100.2");
    expect(visitorFrom(new Headers()).ip).toBe("unknown");
    expect(device(v.userAgent)).toBe("Chrome on macOS");
    expect(device("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605 Version/17.0 Mobile Safari/604.1")).toBe("Safari on iOS");
  });

  it("records page views, skips a repeat within 10 seconds, and groups them by IP", async () => {
    const ip = `203.0.113.${Math.floor(Math.random() * 200) + 20}`;
    await q("DELETE FROM site_visits WHERE ip = $1", [ip]);
    const uid = await newUser("guest");
    await recordVisit({ ip, country: "IN", city: "Pune", path: "/", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/126.0 Safari/537", userId: uid });
    await recordVisit({ ip, path: "/" }); // the same page again straight away: not counted
    await recordVisit({ ip, path: "/demo" });
    await recordVisit({ ip, path: "/steps/intent" });
    const v = await visitorsView(7);
    const row = v.visitors.find((r) => r.ip === ip)!;
    expect(row.visits).toBe(3);
    expect(row.pages.sort()).toEqual(["/", "/demo", "/steps/intent"]);
    expect(row).toMatchObject({ country: "IN", city: "Pune", device: "Chrome on Windows" });
    expect(row.people.length).toBe(1);
    expect(v.recent.filter((r) => r.ip === ip)).toHaveLength(3);
    expect(v.totals.ips).toBeGreaterThanOrEqual(1);
  });

  it("filters by period and clears visits older than 90 days", async () => {
    const ip = "198.51.100.77";
    await q("DELETE FROM site_visits WHERE ip = $1", [ip]);
    await q("INSERT INTO site_visits (ip, path, at) VALUES ($1, '/old', now() - interval '100 days'), ($1, '/week', now() - interval '3 days')", [ip]);
    expect((await visitorsView(1)).visitors.some((r) => r.ip === ip)).toBe(false);
    expect((await visitorsView(7)).visitors.find((r) => r.ip === ip)?.pages).toEqual(["/week"]);
    expect((await q("SELECT 1 FROM site_visits WHERE ip = $1 AND path = '/old'", [ip])).length).toBe(0);
  });

  it("the key unlocks only when it's set and right, and the cookie follows the key", () => {
    const before = process.env.VISITS_KEY;
    try {
      delete process.env.VISITS_KEY;
      expect(keyMatches("12345")).toBe(false);
      process.env.VISITS_KEY = "12345";
      expect(keyMatches("12345")).toBe(true);
      expect(keyMatches("1234")).toBe(false);
      expect(cookieGrants(keyToken("12345"))).toBe(true);
      expect(cookieGrants("forged")).toBe(false);
      process.env.VISITS_KEY = "a-new-key";
      expect(cookieGrants(keyToken("12345"))).toBe(false);
    } finally {
      if (before === undefined) delete process.env.VISITS_KEY; else process.env.VISITS_KEY = before;
    }
  });
});
