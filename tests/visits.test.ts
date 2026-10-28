import { afterAll, describe, expect, it } from "vitest";
import { closePool, q } from "@/lib/db";
import crypto from "node:crypto";
import { PingSchema, cookieGrants, device, keyMatches, keyToken, recordPing, recordVisit, visitorFrom, visitorsView } from "@/lib/visits";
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

  it("times each page view: in view, still there, moved on, closed, gone quiet, and older visits not available", async () => {
    const ip = "198.51.100.91";
    await q("DELETE FROM site_visits WHERE ip = $1", [ip]);
    const session = crypto.randomUUID();
    const [a, b, c, d, e] = Array.from({ length: 5 }, () => crypto.randomUUID());
    await q("INSERT INTO site_visits (ip, path, at) VALUES ($1, '/before', now() - interval '2 days')", [ip]); // from before timing
    for (const [view, path] of [[a, "/"], [b, "/steps/intent"], [c, "/steps/model"], [d, "/steps/sources"], [e, "/steps/context"]]) {
      await recordVisit({ ip, path, viewId: view, sessionId: session });
    }
    await recordVisit({ ip, path: "/", viewId: a, sessionId: session }); // the same view again: once
    // Timed views are never skipped as repeats: two views of one page a moment apart are two views.
    expect((await q("SELECT 1 FROM site_visits WHERE ip = $1 AND view_id IS NOT NULL", [ip])).length).toBe(5);
    // Pages open only a moment ago can't claim more time than that.
    await q("UPDATE site_visits SET at = now() - interval '5 minutes' WHERE ip = $1 AND view_id IS NOT NULL", [ip]);
    await recordPing({ view: a, seq: 3, activeMs: 40_000, hidden: false, end: "moved" });
    await recordPing({ view: b, seq: 1, activeMs: 20_000, hidden: false });
    await recordPing({ view: c, seq: 2, activeMs: 30_000, hidden: true });
    await recordPing({ view: c, seq: 1, activeMs: 25_000, hidden: false }); // older, arriving late: keeps the newer state
    await recordPing({ view: d, seq: 1, activeMs: 99 * 60_000, hidden: false, end: "closed" }); // more than the 5 minutes it was open
    await recordPing({ view: d, seq: 2, activeMs: 10_000, hidden: false }); // after closing: still closed
    await recordPing({ view: e, seq: 1, activeMs: 5_000, hidden: false });
    await q("UPDATE site_visits SET last_ping_at = now() - interval '10 minutes' WHERE view_id = $1", [e]); // and then nothing
    const v = await visitorsView(7);
    const by = Object.fromEntries(v.recent.filter((r) => r.ip === ip).map((r) => [r.path, r]));
    expect(by["/before"]).toMatchObject({ status: "na", active_ms: null });
    expect(by["/"]).toMatchObject({ status: "moved", active_ms: 40_000 });
    expect(by["/steps/intent"]).toMatchObject({ status: "here", active_ms: 20_000 });
    expect(by["/steps/model"]).toMatchObject({ status: "background", active_ms: 30_000 });
    expect(by["/steps/sources"].status).toBe("closed");
    expect(by["/steps/sources"].active_ms).toBeLessThanOrEqual(5 * 60_000 + 6_000);
    expect(by["/steps/context"].status).toBe("lost");
    // One session for the tab, its pages in order; the IP adds up its timed views and counts the rest.
    const s = v.sessions.find((x) => x.session_id === session)!;
    expect(s.pages).toEqual(["/", "/steps/intent", "/steps/model", "/steps/sources", "/steps/context"]);
    expect(s).toMatchObject({ views: 5, status: "lost" });
    expect(s.time_ms).toBe(40_000 + 20_000 + 30_000 + by["/steps/sources"].active_ms! + 5_000);
    const row = v.visitors.find((x) => x.ip === ip)!;
    expect(row).toMatchObject({ untimed: 1, time_ms: s.time_ms });
  });

  it("records the steps of a demo watched, and leaves old demo views not available", async () => {
    const ip = "198.51.100.92";
    await q("DELETE FROM site_visits WHERE ip = $1", [ip]);
    await q("INSERT INTO site_visits (ip, path, at) VALUES ($1, '/revenue-gtm-demo', now() - interval '3 days')", [ip]);
    const view = crypto.randomUUID();
    await recordVisit({ ip, path: "/revenue-gtm-demo", viewId: view, sessionId: crypto.randomUUID() });
    await q("UPDATE site_visits SET at = now() - interval '3 minutes' WHERE view_id = $1", [view]);
    const demo = { total: 8, watchedMs: 90_000, playingMs: 80_000, furthest: 6, current: 6, done: false, steps: [{ n: 1, title: "Step 1 · Discover what you need", ms: 30_000 }, { n: 6, title: "Step 6 · Retrieval & answer", ms: 60_000 }] };
    expect(PingSchema.parse({ view, seq: 1, activeMs: 100_000, hidden: false, demo })).toBeTruthy();
    await recordPing({ view, seq: 1, activeMs: 100_000, hidden: false, demo });
    const v = await visitorsView(7);
    const rows = v.demos.filter((r) => r.ip === ip);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ demo_name: "Revenue demo", status: "here", active_ms: 100_000, demo: { watchedMs: 90_000, furthest: 6, steps: [{ n: 1 }, { n: 6 }] } });
    expect(rows[1]).toMatchObject({ demo_name: "Revenue demo", status: "na", active_ms: null, demo: null });
    expect(v.totals.demos).toBeGreaterThanOrEqual(1);
  });

  it("a page opened in a background tab is not counted as looked at", async () => {
    const ip = "198.51.100.94", view = crypto.randomUUID();
    await q("DELETE FROM site_visits WHERE ip = $1", [ip]);
    await recordVisit({ ip, path: "/demo", viewId: view, sessionId: crypto.randomUUID(), hidden: true });
    expect((await visitorsView(1)).recent.find((r) => r.ip === ip)).toMatchObject({ status: "background", active_ms: 0 });
  });

  it("drops signals that are malformed, unknown, or for views older than a day", async () => {
    expect(PingSchema.safeParse({ view: "not-an-id", seq: 1, activeMs: 1, hidden: false }).success).toBe(false);
    expect(PingSchema.safeParse({ view: crypto.randomUUID(), seq: 1, activeMs: -5, hidden: false }).success).toBe(false);
    expect(PingSchema.safeParse({ view: crypto.randomUUID(), seq: 1, activeMs: 1, hidden: false, end: "exploded" }).success).toBe(false);
    expect(await recordPing({ view: crypto.randomUUID(), seq: 1, activeMs: 1000, hidden: false })).toBe(false);
    const ip = "198.51.100.93", view = crypto.randomUUID();
    await q("DELETE FROM site_visits WHERE ip = $1", [ip]);
    await q("INSERT INTO site_visits (ip, path, at, view_id, active_ms) VALUES ($1, '/', now() - interval '2 days', $2, 1000)", [ip, view]);
    expect(await recordPing({ view, seq: 1, activeMs: 999_999, hidden: false })).toBe(false);
    expect((await q<{ active_ms: number }>("SELECT active_ms FROM site_visits WHERE view_id = $1", [view]))[0].active_ms).toBe(1000);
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
