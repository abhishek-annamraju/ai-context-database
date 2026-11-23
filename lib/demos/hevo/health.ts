/**
 * Step 5: health and readiness. The pipeline log says what is broken right now; lineage says what that
 * breaks downstream; together they give each metric and each role a trust badge, a plain-English root
 * cause and the smallest fix.
 */
import type { LogEntry, RawData } from "./types";
import { hoursBetween } from "./types";

/** Log kinds that are pipeline problems. Spikes are business signals, kept as change events instead. */
export const HEALTH_KINDS = new Set(["slot_lag", "oauth_expiry", "rate_limit", "partial_load", "schema_drift", "binlog_gap", "webhook_delay", "api_timeout"]);
export type Trust = "ready" | "warning" | "not-ready";

export const openAt = (raw: RawData, asOf: string) => raw.log.filter((l) => HEALTH_KINDS.has(l.kind) && l.ts <= asOf && (l.resolved === null || l.resolved > asOf));

/** Upstream and downstream walks over the lineage graph. */
export function downstream(raw: RawData, from: string) {
  const seen = new Set<string>(), q = [from];
  while (q.length) { const x = q.shift()!; for (const [a, b] of raw.lineage.edges) if (a === x && !seen.has(b)) { seen.add(b); q.push(b); } }
  return [...seen];
}
export function upstream(raw: RawData, to: string) {
  const seen = new Set<string>(), q = [to];
  while (q.length) { const x = q.shift()!; for (const [a, b] of raw.lineage.edges) if (b === x && !seen.has(a)) { seen.add(a); q.push(a); } }
  return [...seen];
}
const node = (raw: RawData, id: string) => raw.lineage.nodes.find((n) => n.id === id)!;
/** What a broken source object breaks: models, dashboards and syncs (raw tables left out). */
export function blastRadius(raw: RawData, source: string) {
  return downstream(raw, source).map((id) => node(raw, id)).filter((n) => n.kind !== "table");
}

/** Per connector at a moment: healthy, lagging, warning; when it last synced; failed events in the last day. */
const SYNC_MIN: Record<string, number> = { pg: 1, mysql: 1, stripe: 2, ld: 2, sf: 15, hs: 15, zd: 15, fathom: 30, gads: 360 };
const minus = (ts: string, m: number) => { const t = Number(ts.slice(11, 13)) * 60 + Number(ts.slice(14, 16)) - m; const d = Number(ts.slice(8, 10)) + Math.floor(t / 1440); const r = ((t % 1440) + 1440) % 1440; return `${ts.slice(0, 8)}${String(d).padStart(2, "0")} ${String(Math.floor(r / 60)).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}`; };
export function connectorStatus(raw: RawData, asOf: string) {
  const open = openAt(raw, asOf);
  return raw.connectors.map((c) => {
    const mine = open.filter((l) => l.connector === c.id);
    const worst = mine.find((l) => l.severity === "critical") ?? mine.find((l) => l.severity === "warning") ?? null;
    const stale = mine.find((l) => l.kind === "slot_lag" || l.kind === "oauth_expiry");
    const day = raw.log.filter((l) => l.connector === c.id && l.ts <= asOf && hoursBetween(l.ts, asOf) <= 24);
    const unreplayed = day.filter((l) => l.resolved === null || l.resolved > asOf);
    return {
      ...c, issue: worst, status: (worst?.severity === "critical" ? "not-ready" : worst ? "warning" : "ready") as Trust,
      lastSync: stale ? stale.ts : minus(asOf, SYNC_MIN[c.id] ?? 15),
      failedEvents: day.reduce((s, l) => s + (l.failedEvents ?? 0), 0),
      failedOpen: unreplayed.reduce((s, l) => s + (l.failedEvents ?? 0), 0),
      drift: mine.filter((l) => l.kind === "schema_drift").map((l) => l.field ?? ""),
    };
  });
}

export interface Check { name: string; ok: boolean | "warn"; value: string }
/** A metric's trust badge: every source behind it, checked for freshness, failures and drift. */
export function metricTrust(raw: RawData, metricId: string, asOf: string, idMatch: number, tagCoverage: number) {
  const m = raw.lineage.metrics.find((x) => x.id === metricId)!;
  const srcs = upstream(raw, m.from).filter((id) => node(raw, id).kind === "source");
  const conns = new Set(srcs.map((s) => s.split(".")[0]));
  const st = connectorStatus(raw, asOf).filter((c) => conns.has(c.id));
  const lag = st.find((c) => c.issue && (c.issue.kind === "slot_lag" || c.issue.kind === "oauth_expiry"));
  const failed = st.reduce((s, c) => s + c.failedEvents, 0), failedOpen = st.reduce((s, c) => s + c.failedOpen, 0);
  const drift = st.flatMap((c) => c.drift);
  const checks: Check[] = [
    { name: "Freshness", ok: !lag, value: lag ? `${Math.round(hoursBetween(lag.issue!.ts, asOf))}h stale (${lag.name})` : "Up to date" },
    { name: "Completeness", ok: !lag, value: lag ? `Missing changes since ${lag.issue!.ts.slice(11)}` : "All changes arrived" },
    { name: "Failed events", ok: failedOpen ? "warn" : true, value: failed === 0 ? "None in 24h" : failedOpen ? `${failedOpen} not replayed yet` : `${failed} in 24h, all replayed` },
    { name: "Schema drift", ok: drift.length ? "warn" : true, value: drift.length ? `New field: ${drift.join(", ")}` : "None" },
    { name: "Identity match", ok: idMatch >= 0.95 ? true : "warn", value: `${Math.round(idMatch * 100)} of 100 accounts linked` },
    { name: "Tag coverage", ok: tagCoverage >= 0.9 ? true : "warn", value: `${Math.round(tagCoverage * 100)} of 100 records tagged` },
  ];
  const status: Trust = checks.some((c) => c.ok === false) ? "not-ready" : checks.some((c) => c.ok === "warn") ? "warning" : "ready";
  return { metric: m, sources: srcs, checks, status };
}

/** The one open critical incident at a moment, explained: cause, blast radius and the smallest fix. */
export function incidentAt(raw: RawData, asOf: string) {
  const l = openAt(raw, asOf).find((x) => x.severity === "critical") ?? raw.log.find((x) => x.severity === "critical")!;
  return explain(raw, l, asOf);
}
export function explain(raw: RawData, l: LogEntry, asOf: string) {
  const src = `${l.connector}.${l.object}`;
  const blast = blastRadius(raw, src);
  const end = l.resolved && l.resolved <= asOf ? l.resolved : asOf;
  const c = raw.company.costPerMillionEvents;
  const conn = raw.connectors.find((x) => x.id === l.connector)!;
  return {
    entry: l, source: src, connector: conn,
    staleHours: Math.round(hoursBetween(l.ts, end)),
    fixedAt: l.resolved && l.resolved <= asOf ? l.resolved : null,
    steps: [
      l.cause ?? l.detail,
      `So changes to ${l.object} stopped arriving in ${raw.company.destination} at ${l.ts.slice(11)}.`,
      `dbt rebuilt ${blast.filter((n) => n.kind === "model").map((n) => n.name.replace("dbt · ", "")).join(" and ")} at 06:00 from the old rows.`,
      `So the ${blast.filter((n) => n.kind === "dashboard").map((n) => n.name).join(" and ")} showed last night's revenue as if it were current.`,
    ],
    blast,
    fix: {
      scope: "table" as const, table: l.object, events: l.events ?? 0, cost: ((l.events ?? 0) / 1e6) * c,
      fullEvents: l.fullReloadEvents ?? 0, fullCost: ((l.fullReloadEvents ?? 0) / 1e6) * c,
    },
  };
}
export type Incident = ReturnType<typeof explain>;

/** Readiness per role: every source a role's questions need, checked at a moment. */
export function roleReadiness(raw: RawData, asOf: string) {
  const st = new Map(connectorStatus(raw, asOf).map((c) => [c.id as string, c]));
  return raw.roles.map((r) => {
    const needs = [...new Set(r.questions.flatMap((q) => q.needs))].filter((n) => n !== "pipeline" && n !== "status_page");
    const issues = needs.map((n) => st.get(n)).filter((c) => c && c.issue).map((c) => ({ source: c!.name, status: c!.status, detail: c!.issue!.detail }));
    const status: Trust = issues.some((i) => i.status === "not-ready") ? "not-ready" : issues.length ? "warning" : "ready";
    return { person: r.person, role: r.role, status, issues };
  });
}
