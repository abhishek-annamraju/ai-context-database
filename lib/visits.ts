/**
 * Who visited the site. Each page view sends a beacon (components/VisitBeacon.tsx); the server
 * records the visitor's IP and rough location from the host's headers (Vercel sets x-real-ip,
 * x-forwarded-for and x-vercel-ip-country / -city). /admin/visitors lists them for whoever holds
 * VISITS_KEY, or for an admin account. Visits are kept for 90 days.
 *
 * Page views also say how long they were looked at, with no login (lib/visitTrack.ts): a random
 * id per view and per browser tab, "still here" signals while the page stays open, and how it
 * ended. A demo page adds the steps watched and for how long. Older visits have none of this.
 */
import crypto from "node:crypto";
import { z } from "zod";
import { one, q } from "./db";
import { BACKGROUND_S, DEMO_PAGES, HERE_S, type DemoSummary, type Ping, type ViewStatus } from "./visitTrack";

export const RETENTION_DAYS = 90;
export const KEY_COOKIE = "ctx_visits";
export const KEY_MAX_AGE_S = 12 * 60 * 60;

const cap = (s: string | null | undefined, n: number) => (s ? s.slice(0, n) : null);

/** The visitor's IP and location as the host reports them. */
export function visitorFrom(h: Headers) {
  const ip = h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const dec = (v: string | null) => { if (!v) return null; try { return decodeURIComponent(v); } catch { return v; } };
  return { ip: ip.slice(0, 64), country: cap(h.get("x-vercel-ip-country"), 8), city: cap(dec(h.get("x-vercel-ip-city")), 80), userAgent: cap(h.get("user-agent"), 300) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isViewId = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
export const isSessionId = (s: unknown): s is string => typeof s === "string" && /^[\w-]{8,64}$/.test(s);

/**
 * Records one page view. A timed view (with its own id) is recorded once; an untimed one is
 * skipped if the same IP opened the same page in the last 10 seconds.
 */
export async function recordVisit(v: { ip: string; country?: string | null; city?: string | null; path: string; referrer?: string | null; userAgent?: string | null; userId?: string | null; viewId?: string | null; sessionId?: string | null; hidden?: boolean }) {
  if (v.viewId) {
    await q(
      `INSERT INTO site_visits (ip, country, city, path, referrer, user_agent, user_id, view_id, session_id, active_ms, last_ping_at, ping_seq, hidden)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, now(), 0, $10) ON CONFLICT (view_id) DO NOTHING`,
      [v.ip.slice(0, 64), v.country ?? null, v.city ?? null, v.path.slice(0, 300), cap(v.referrer, 300), cap(v.userAgent, 300), v.userId ?? null, v.viewId, v.sessionId ?? null, v.hidden ?? false],
    );
    return;
  }
  await q(
    `INSERT INTO site_visits (ip, country, city, path, referrer, user_agent, user_id)
     SELECT $1, $2, $3, $4, $5, $6, $7
     WHERE NOT EXISTS (SELECT 1 FROM site_visits WHERE ip = $1 AND path = $4 AND at > now() - interval '10 seconds')`,
    [v.ip.slice(0, 64), v.country ?? null, v.city ?? null, v.path.slice(0, 300), cap(v.referrer, 300), cap(v.userAgent, 300), v.userId ?? null],
  );
}

const MAX_MS = 86_400_000;
const ms = z.number().min(0).max(MAX_MS);
const step = z.number().int().min(0).max(40);
/** A signal as it arrives: checked, and capped, before anything is stored. */
export const PingSchema = z.object({
  view: z.string().regex(UUID), seq: z.number().int().min(0).max(1_000_000), activeMs: ms, hidden: z.boolean(),
  end: z.enum(["moved", "closed"]).optional(),
  demo: z.object({
    total: z.number().int().min(1).max(40), steps: z.array(z.object({ n: step, title: z.string().max(120), ms })).max(40),
    watchedMs: ms, playingMs: ms, furthest: step, current: step.nullable(), done: z.boolean(),
  }).nullable().optional(),
});

/**
 * A "still here" signal for a timed page view (or its last one, with how it ended). Time can't
 * exceed how long the page has been open; a signal older than one already stored only adds time.
 * Views older than a day are left alone. False when there's no such view.
 */
export async function recordPing(p: Ping) {
  const row = await one<{ open_ms: number }>(`SELECT (extract(epoch FROM now() - at) * 1000)::float8 AS open_ms FROM site_visits WHERE view_id = $1 AND at > now() - interval '1 day'`, [p.view]);
  if (!row) return false;
  const most = row.open_ms + 5000, active = Math.round(Math.min(p.activeMs, most));
  const cut = (x: number) => Math.round(Math.min(x, active));
  const demo: DemoSummary | null = p.demo ? {
    ...p.demo, watchedMs: cut(p.demo.watchedMs), playingMs: cut(Math.min(p.demo.playingMs, p.demo.watchedMs)),
    steps: p.demo.steps.map((s) => ({ n: s.n, title: s.title.slice(0, 120), ms: cut(s.ms) })),
  } : null;
  await q(
    `UPDATE site_visits SET
       active_ms = GREATEST(COALESCE(active_ms, 0), $2),
       last_ping_at = now(),
       hidden = CASE WHEN $3 > COALESCE(ping_seq, -1) THEN $4 ELSE hidden END,
       demo = CASE WHEN $3 > COALESCE(ping_seq, -1) AND $5::jsonb IS NOT NULL THEN $5::jsonb ELSE demo END,
       ended_at = CASE WHEN $6::text IS NOT NULL THEN COALESCE(ended_at, now()) ELSE ended_at END,
       end_reason = COALESCE(end_reason, $6::text),
       ping_seq = GREATEST(COALESCE(ping_seq, -1), $3)
     WHERE view_id = $1`,
    [p.view, active, p.seq, p.hidden, demo ? JSON.stringify(demo) : null, p.end ?? null],
  );
  return true;
}

/** How each view stands, worked out when the page is read: older visits are "na" (not available). */
const STATUS = `CASE WHEN v.view_id IS NULL THEN 'na'
  WHEN v.ended_at IS NOT NULL THEN v.end_reason
  WHEN NOT COALESCE(v.hidden, false) AND v.last_ping_at > now() - interval '${HERE_S} seconds' THEN 'here'
  WHEN v.hidden AND v.last_ping_at > now() - interval '${BACKGROUND_S} seconds' THEN 'background'
  ELSE 'lost' END`;
/** Time in view: null for views from before timing began. */
const TIMED = `CASE WHEN v.view_id IS NULL THEN NULL ELSE v.active_ms END`;

/** A short "Chrome on macOS" from a user agent. */
export function device(ua: string | null): string {
  if (!ua) return "unknown";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /bot|crawl|spider/i.test(ua) ? "Bot" : "Other";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "other";
  return `${browser} on ${os}`;
}

/** One IP. `time_ms` adds up its timed views (null if none were timed); `untimed` counts the older ones. */
export interface VisitorRow { ip: string; country: string | null; city: string | null; visits: number; first_seen: string; last_seen: string; pages: string[]; device: string; people: string[]; time_ms: number | null; untimed: number }
/** One page view: `active_ms` is null and `status` "na" for views from before timing began. */
export interface VisitRow { at: string; ip: string; path: string; country: string | null; city: string | null; device: string; name: string | null; active_ms: number | null; status: ViewStatus; last_ping_at: string | null; demo: DemoSummary | null; demo_name: string | null }
/** One browser tab: its timed page views in order, and how the last one stands. */
export interface SessionRow { session_id: string; started: string; last_seen: string; views: number; time_ms: number; pages: string[]; ip: string; country: string | null; city: string | null; device: string; name: string | null; status: ViewStatus; last_ping_at: string | null }

/** Everyone who visited in the last `days` days, by IP, plus the latest visits. Old visits are cleared first. */
export async function visitorsView(days: number) {
  const d = Math.max(1, Math.min(RETENTION_DAYS, Math.round(days)));
  await q(`DELETE FROM site_visits WHERE at < now() - make_interval(days => $1)`, [RETENTION_DAYS]);
  const rows = await q<Omit<VisitorRow, "device"> & { ua: string | null }>(
    `SELECT v.ip,
            (array_agg(v.country ORDER BY v.at DESC) FILTER (WHERE v.country IS NOT NULL))[1] AS country,
            (array_agg(v.city ORDER BY v.at DESC) FILTER (WHERE v.city IS NOT NULL))[1] AS city,
            COUNT(*)::int AS visits, MIN(v.at) AS first_seen, MAX(v.at) AS last_seen,
            (SELECT array_agg(p ORDER BY n DESC, p) FROM (SELECT path AS p, COUNT(*) n FROM site_visits x WHERE x.ip = v.ip AND x.at > now() - make_interval(days => $1) GROUP BY path ORDER BY n DESC, path LIMIT 5) t) AS pages,
            (array_agg(v.user_agent ORDER BY v.at DESC) FILTER (WHERE v.user_agent IS NOT NULL))[1] AS ua,
            COALESCE(array_agg(DISTINCT u.name) FILTER (WHERE u.name IS NOT NULL), '{}') AS people,
            (SUM(v.active_ms) FILTER (WHERE v.view_id IS NOT NULL))::float8 AS time_ms,
            (COUNT(*) FILTER (WHERE v.view_id IS NULL))::int AS untimed
     FROM site_visits v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.at > now() - make_interval(days => $1)
     GROUP BY v.ip ORDER BY MAX(v.at) DESC LIMIT 1000`,
    [d],
  );
  const view = (where: string, limit: number, params: unknown[]) => q<Omit<VisitRow, "device" | "demo_name"> & { ua: string | null }>(
    `SELECT v.at, v.ip, v.path, v.country, v.city, v.user_agent AS ua, u.name, ${TIMED} AS active_ms, ${STATUS} AS status, v.last_ping_at, v.demo
     FROM site_visits v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.at > now() - make_interval(days => $1) ${where} ORDER BY v.at DESC LIMIT ${limit}`,
    params,
  );
  const recent = await view("", 100, [d]);
  const demos = await view("AND v.path = ANY($2)", 100, [d, Object.keys(DEMO_PAGES)]);
  const sessions = await q<Omit<SessionRow, "device"> & { ua: string | null }>(
    `SELECT v.session_id, MIN(v.at) AS started, MAX(GREATEST(v.at, COALESCE(v.last_ping_at, v.at), COALESCE(v.ended_at, v.at))) AS last_seen,
            COUNT(*)::int AS views, COALESCE(SUM(v.active_ms), 0)::float8 AS time_ms, array_agg(v.path ORDER BY v.at, v.id) AS pages,
            (array_agg(v.ip ORDER BY v.at DESC, v.id DESC))[1] AS ip,
            (array_agg(v.country ORDER BY v.at DESC, v.id DESC) FILTER (WHERE v.country IS NOT NULL))[1] AS country,
            (array_agg(v.city ORDER BY v.at DESC, v.id DESC) FILTER (WHERE v.city IS NOT NULL))[1] AS city,
            (array_agg(v.user_agent ORDER BY v.at DESC, v.id DESC) FILTER (WHERE v.user_agent IS NOT NULL))[1] AS ua,
            (array_agg(u.name ORDER BY v.at DESC, v.id DESC) FILTER (WHERE u.name IS NOT NULL))[1] AS name,
            (array_agg(${STATUS} ORDER BY v.at DESC, v.id DESC))[1] AS status,
            (array_agg(v.last_ping_at ORDER BY v.at DESC, v.id DESC))[1] AS last_ping_at
     FROM site_visits v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.session_id IS NOT NULL AND v.view_id IS NOT NULL AND v.at > now() - make_interval(days => $1)
     GROUP BY v.session_id ORDER BY MAX(v.at) DESC LIMIT 100`,
    [d],
  );
  const totals = await one<{ views: number; ips: number; today: number; timed: number; avg_page_ms: number | null; demos: number; avg_demo_ms: number | null }>(
    `SELECT COUNT(*)::int AS views, COUNT(DISTINCT ip)::int AS ips,
            COUNT(DISTINCT ip) FILTER (WHERE at > now() - interval '1 day')::int AS today,
            (COUNT(*) FILTER (WHERE view_id IS NOT NULL))::int AS timed,
            (AVG(active_ms) FILTER (WHERE view_id IS NOT NULL))::float8 AS avg_page_ms,
            (COUNT(*) FILTER (WHERE demo IS NOT NULL AND (demo->>'watchedMs')::float8 > 0))::int AS demos,
            (AVG((demo->>'watchedMs')::float8) FILTER (WHERE demo IS NOT NULL AND (demo->>'watchedMs')::float8 > 0))::float8 AS avg_demo_ms
     FROM site_visits WHERE at > now() - make_interval(days => $1)`,
    [d],
  );
  const named = (r: Omit<VisitRow, "device" | "demo_name"> & { ua: string | null }): VisitRow => { const { ua, ...x } = r; return { ...x, device: device(ua), demo_name: DEMO_PAGES[r.path] ?? null }; };
  return {
    days: d,
    totals: totals ?? { views: 0, ips: 0, today: 0, timed: 0, avg_page_ms: null, demos: 0, avg_demo_ms: null },
    visitors: rows.map(({ ua, ...r }) => ({ ...r, pages: r.pages ?? [], device: device(ua) })),
    recent: recent.map(named),
    demos: demos.map(named),
    sessions: sessions.map(({ ua, ...r }) => ({ ...r, device: device(ua) })),
  };
}
export type VisitorsView = Awaited<ReturnType<typeof visitorsView>>;

// ------------------------------------------------------------------ the key
/** The key set by the site owner, or null when key access is off. */
export const visitsKey = () => (process.env.VISITS_KEY?.trim() ? process.env.VISITS_KEY.trim() : null);

/** What the access cookie holds: a signature of the key, so changing the key signs everyone out. */
export function keyToken(key: string) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET ?? "").update(`visits:${key}`).digest("base64url");
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Is this the right key? Constant-time, and false when key access is off. */
export function keyMatches(given: string) {
  const key = visitsKey();
  return !!key && same(keyToken(given), keyToken(key));
}

/** Does this cookie value grant access? */
export function cookieGrants(value: string | undefined) {
  const key = visitsKey();
  return !!key && !!value && same(value, keyToken(key));
}
