/**
 * Who visited the site. Each page view sends a beacon (components/VisitBeacon.tsx); the server
 * records the visitor's IP and rough location from the host's headers (Vercel sets x-real-ip,
 * x-forwarded-for and x-vercel-ip-country / -city). /admin/visitors lists them for whoever holds
 * VISITS_KEY, or for an admin account. Visits are kept for 90 days.
 */
import crypto from "node:crypto";
import { one, q } from "./db";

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

/** Records one page view, unless the same IP opened the same page in the last 10 seconds. */
export async function recordVisit(v: { ip: string; country?: string | null; city?: string | null; path: string; referrer?: string | null; userAgent?: string | null; userId?: string | null }) {
  await q(
    `INSERT INTO site_visits (ip, country, city, path, referrer, user_agent, user_id)
     SELECT $1, $2, $3, $4, $5, $6, $7
     WHERE NOT EXISTS (SELECT 1 FROM site_visits WHERE ip = $1 AND path = $4 AND at > now() - interval '10 seconds')`,
    [v.ip.slice(0, 64), v.country ?? null, v.city ?? null, v.path.slice(0, 300), cap(v.referrer, 300), cap(v.userAgent, 300), v.userId ?? null],
  );
}

/** A short "Chrome on macOS" from a user agent. */
export function device(ua: string | null): string {
  if (!ua) return "unknown";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /bot|crawl|spider/i.test(ua) ? "Bot" : "Other";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "other";
  return `${browser} on ${os}`;
}

export interface VisitorRow { ip: string; country: string | null; city: string | null; visits: number; first_seen: string; last_seen: string; pages: string[]; device: string; people: string[] }
export interface VisitRow { at: string; ip: string; path: string; country: string | null; city: string | null; device: string; name: string | null }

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
            COALESCE(array_agg(DISTINCT u.name) FILTER (WHERE u.name IS NOT NULL), '{}') AS people
     FROM site_visits v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.at > now() - make_interval(days => $1)
     GROUP BY v.ip ORDER BY MAX(v.at) DESC LIMIT 1000`,
    [d],
  );
  const recent = await q<Omit<VisitRow, "device"> & { ua: string | null }>(
    `SELECT v.at, v.ip, v.path, v.country, v.city, v.user_agent AS ua, u.name
     FROM site_visits v LEFT JOIN users u ON u.id = v.user_id
     WHERE v.at > now() - make_interval(days => $1) ORDER BY v.at DESC LIMIT 100`,
    [d],
  );
  const totals = await one<{ views: number; ips: number; today: number }>(
    `SELECT COUNT(*)::int AS views, COUNT(DISTINCT ip)::int AS ips,
            COUNT(DISTINCT ip) FILTER (WHERE at > now() - interval '1 day')::int AS today
     FROM site_visits WHERE at > now() - make_interval(days => $1)`,
    [d],
  );
  return {
    days: d,
    totals: totals ?? { views: 0, ips: 0, today: 0 },
    visitors: rows.map(({ ua, ...r }) => ({ ...r, pages: r.pages ?? [], device: device(ua) })),
    recent: recent.map(({ ua, ...r }) => ({ ...r, device: device(ua) })),
  };
}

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
