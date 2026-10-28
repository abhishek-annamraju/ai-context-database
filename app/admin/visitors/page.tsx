"use client";
/**
 * Who visited the site, by IP: unlocked with the visits key (VISITS_KEY on the server) or by an
 * admin account. It stands outside the app shell and needs no session, so opening it doesn't
 * create a guest. Each page view shows how long it was in view and whether the visitor is still
 * there; demo videos show the steps watched and for how long; sessions group a browser tab's
 * pages. Visits from before timing began show "Not available". See lib/visits.ts.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Stat, cx } from "@/components/ui";
import type { SessionRow, VisitRow, VisitorsView } from "@/lib/visits";
import type { ViewStatus } from "@/lib/visitTrack";

type View = VisitorsView;
type State = { kind: "loading" } | { kind: "locked"; keyOn: boolean } | { kind: "open"; view: View };

const RANGES = [1, 7, 30, 90];
const when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const place = (r: { country: string | null; city: string | null }) => [r.city, r.country].filter(Boolean).join(", ") || "—";
const NA = "Not available";
/** "45s", "2m 05s", "1h 03m"; null is a view from before timing began. */
const dur = (ms: number | null | undefined) => {
  if (ms === null || ms === undefined) return NA;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};
const STATUS: Record<ViewStatus, { label: string; cls: string }> = {
  here: { label: "On the page now", cls: "bg-ok-soft text-tint-teal-ink" },
  background: { label: "Open in a background tab", cls: "bg-warn-soft text-warn" },
  moved: { label: "Went to another page", cls: "bg-paper-peri text-ink" },
  closed: { label: "Closed the tab or left", cls: "bg-paper-peri text-ink" },
  lost: { label: "No signal", cls: "bg-bad-soft text-bad" },
  na: { label: NA, cls: "bg-paper text-ink-soft" },
};
function Status({ s, last }: { s: ViewStatus; last: string | null }) {
  const x = STATUS[s];
  return <span className={cx("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold", x.cls)}>{x.label}{s === "lost" && last ? ` since ${when(last)}` : ""}</span>;
}
/** A page path, readable on its tint. */
const PathChip = ({ p }: { p: string }) => <span className="inline-flex items-center rounded-full bg-paper-peri px-2 py-0.5 text-xs font-medium text-ink">{p}</span>;
/** Does this row match the filter? */
const hit = (f: string, xs: (string | null | undefined)[]) => !f || xs.some((x) => x?.toLowerCase().includes(f));

export default function VisitorsPage() {
  const [days, setDays] = useState(7);
  const [state, setState] = useState<State>({ kind: "loading" });
  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/visits?days=${days}`, { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    setState(res.ok ? { kind: "open", view: body as View } : { kind: "locked", keyOn: !!(body as { keyOn?: boolean }).keyOn });
  }, [days]);
  useEffect(() => { load(); }, [load]);
  const lock = async () => { await fetch("/api/admin/visits", { method: "DELETE" }); setState({ kind: "locked", keyOn: true }); };

  return (
    <div className="min-h-screen bg-hero">
      <div className="mx-auto max-w-6xl px-4 py-6">
        <header className="mb-5 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-glow">Admin</p>
            <h1 className="font-serif text-[1.75rem] font-semibold text-ink">Visitors</h1>
            <p className="text-sm text-ink-soft">Everyone who opened the site, by IP address. Kept for 90 days.</p>
          </div>
          {state.kind === "open" && <Button onClick={lock}>Lock</Button>}
          <Link href="/" className="text-sm font-medium text-brand-deep hover:underline">Open the app →</Link>
        </header>
        {state.kind === "loading" && <p className="text-sm text-ink-soft">Loading…</p>}
        {state.kind === "locked" && <Unlock keyOn={state.keyOn} onOpen={load} />}
        {state.kind === "open" && <Visitors view={state.view} days={days} setDays={setDays} />}
      </div>
    </div>
  );
}

function Unlock({ keyOn, onOpen }: { keyOn: boolean; onOpen: () => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true), setError(null);
    const res = await fetch("/api/admin/visits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }) });
    setBusy(false);
    if (res.ok) { setKey(""); onOpen(); } else setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't unlock.");
  };
  if (!keyOn) return <p className="max-w-md rounded-2xl border border-paper-line bg-white p-5 text-sm text-ink shadow-card">Key access is off. Set <code className="rounded bg-paper px-1">VISITS_KEY</code> on the server, or <a href="/login?admin=1" className="font-medium text-brand-deep hover:underline">sign in with an admin account</a>.</p>;
  return (
    <form onSubmit={(e) => (e.preventDefault(), submit())} className="max-w-sm rounded-2xl border border-paper-line bg-white p-5 shadow-card">
      <label htmlFor="visits-key" className="block text-sm font-semibold text-ink">Enter the key</label>
      <div className="mt-2 flex gap-2">
        <input id="visits-key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-paper-edge px-3 text-sm" />
        <Button type="submit" variant="primary" disabled={busy || !key}>{busy ? "Checking…" : "Unlock"}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      <p className="mt-3 text-xs text-ink-soft">Have an admin account? <a href="/login?admin=1" className="font-medium text-brand-deep hover:underline">Sign in</a></p>
    </form>
  );
}

function Visitors({ view, days, setDays }: { view: View; days: number; setDays: (d: number) => void }) {
  const [filter, setFilter] = useState("");
  const f = filter.trim().toLowerCase();
  const rows = useMemo(() => view.visitors.filter((v) => hit(f, [v.ip, v.country, v.city, v.device, ...v.pages, ...v.people])), [view, f]);
  const demos = useMemo(() => view.demos.filter((r) => hit(f, [r.ip, r.country, r.city, r.device, r.path, r.name, r.demo_name])), [view, f]);
  const timedDemos = demos.filter((r) => r.status !== "na"), oldDemos = demos.filter((r) => r.status === "na");
  const sessions = useMemo(() => view.sessions.filter((r) => hit(f, [r.ip, r.country, r.city, r.device, r.name, ...r.pages])), [view, f]);
  const recent = useMemo(() => view.recent.filter((r) => hit(f, [r.ip, r.country, r.city, r.device, r.path, r.name])), [view, f]);
  const period = days === 1 ? "last 24 hours" : `last ${days} days`;
  const csv = () => {
    const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const lines = [["ip", "city", "country", "visits", "time_on_site_s", "untimed_visits", "first_seen", "last_seen", "device", "pages", "people"], ...rows.map((v) => [v.ip, v.city, v.country, v.visits, v.time_ms === null ? "" : Math.round(v.time_ms / 1000), v.untimed, v.first_seen, v.last_seen, v.device, v.pages.join(" "), v.people.join(" ")])];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.map((l) => l.map(esc).join(",")).join("\n")], { type: "text/csv" }));
    a.download = `visitors-${days}d.csv`;
    a.click();
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Period" className="flex rounded-xl border border-paper-line bg-white p-1 shadow-card">
          {RANGES.map((d) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", days === d ? "bg-brand text-white" : "text-ink hover:bg-paper")}>{d === 1 ? "24 hours" : `${d} days`}</button>)}
        </div>
        <label className="sr-only" htmlFor="visits-filter">Filter</label>
        <input id="visits-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by IP, place, page or browser" className="min-h-[40px] min-w-0 flex-1 basis-full rounded-xl border border-paper-edge bg-white px-3 text-sm sm:basis-auto" />
        <Button onClick={csv} disabled={!rows.length}>Download CSV</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Unique visitors (IPs)" value={view.totals.ips} hint={period} />
        <Stat label="Page views" value={view.totals.views} />
        <Stat label="Visitors today" value={view.totals.today} hint="last 24 hours" />
        <Stat label="Avg time on a page" value={view.totals.timed ? dur(view.totals.avg_page_ms) : NA} hint={`${view.totals.timed} timed page view${view.totals.timed === 1 ? "" : "s"}`} />
        <Stat label="Avg demo watch time" value={view.totals.demos ? dur(view.totals.avg_demo_ms) : NA} hint={`${view.totals.demos} demo view${view.totals.demos === 1 ? "" : "s"} started`} />
      </div>
      <p className="text-xs text-ink-soft">Time counts only while a page is in view. Visits from before timing was added show &ldquo;{NA}&rdquo;.</p>

      <section aria-labelledby="demos-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
        <h2 id="demos-h" className="border-b border-paper-line px-4 py-3 font-semibold text-ink">Demo videos <span className="font-normal text-ink-soft">· {timedDemos.length} timed{oldDemos.length > 0 && `, ${oldDemos.length} earlier`}</span></h2>
        <ul aria-label="Demo views" className="divide-y divide-paper-line text-sm">
          {timedDemos.map((r, k) => <DemoView key={k} r={r} />)}
          {!demos.length && <li className="px-4 py-3 text-ink-soft">No demo views in this period.</li>}
          {oldDemos.length > 0 && (
            <li className="px-4 py-2.5">
              <details>
                <summary className="cursor-pointer text-ink-soft">{oldDemos.length} earlier demo view{oldDemos.length === 1 ? "" : "s"}, from before timing was added: watch time and steps {NA.toLowerCase()}</summary>
                <ul className="mt-1.5 space-y-0.5 text-xs">
                  {oldDemos.map((r, k) => <li key={k} className="flex flex-wrap gap-x-3 text-ink"><span className="w-28 text-ink-soft">{when(r.at)}</span><span>{r.demo_name}</span><span className="font-mono">{r.ip}</span><span className="text-ink-soft">{place(r)} · {r.device}{r.name ? ` · ${r.name}` : ""}</span></li>)}
                </ul>
              </details>
            </li>
          )}
        </ul>
      </section>

      <section aria-labelledby="sessions-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
        <h2 id="sessions-h" className="border-b border-paper-line px-4 py-3 font-semibold text-ink">Sessions <span className="font-normal text-ink-soft">· {sessions.length} · one per browser tab</span></h2>
        {!sessions.length ? <p className="px-4 py-4 text-sm text-ink-soft">No timed sessions in this period. Older visits have no session: {NA.toLowerCase()}.</p> : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Sessions table, scrolls sideways on small screens">
            <table className="w-full min-w-[760px] text-sm" aria-label="Sessions">
              <thead className="text-left text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-2">Started</th><th>Visitor</th><th>Pages, in order</th><th>Time on site</th><th className="pr-4">Now</th></tr></thead>
              <tbody>{sessions.map((r) => <SessionLine key={r.session_id} r={r} />)}</tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="ips-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
        <h2 id="ips-h" className="border-b border-paper-line px-4 py-3 font-semibold text-ink">By IP address <span className="font-normal text-ink-soft">· {rows.length}</span></h2>
        {!rows.length ? <p className="px-4 py-4 text-sm text-ink-soft">No visits in this period.</p> : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Visitors table, scrolls sideways on small screens">
            <table className="w-full min-w-[860px] text-sm" aria-label="Visitors by IP">
              <thead className="text-left text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-2">IP</th><th>Location</th><th>Visits</th><th className="whitespace-nowrap pr-3">Time on site</th><th>Pages</th><th>Browser</th><th>First seen</th><th>Last seen</th></tr></thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.ip} className="border-t border-paper-line align-top">
                    <td className="px-4 py-2 font-mono text-xs text-ink">{v.ip}{v.people.length > 0 && <div className="mt-0.5 line-clamp-3 max-w-[240px] font-sans text-[11px] text-ink-soft" title={v.people.join(", ")}>{v.people.join(", ")}</div>}</td>
                    <td className="py-2 text-ink">{place(v)}</td>
                    <td className="py-2 font-semibold tabular-nums text-ink">{v.visits}</td>
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-ink">{dur(v.time_ms)}{v.time_ms !== null && v.untimed > 0 && <div className="text-[11px] text-ink-soft">+ {v.untimed} older, not timed</div>}</td>
                    <td className="py-2"><div className="flex max-w-[260px] flex-wrap gap-1">{v.pages.map((p) => <PathChip key={p} p={p} />)}</div></td>
                    <td className="py-2 text-ink">{v.device}</td>
                    <td className="py-2 text-ink-soft">{when(v.first_seen)}</td>
                    <td className="py-2 pr-4 text-ink">{when(v.last_seen)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="recent-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
        <h2 id="recent-h" className="border-b border-paper-line px-4 py-3 font-semibold text-ink">Latest visits</h2>
        <ul className="divide-y divide-paper-line text-sm">
          {recent.map((r, k) => (
            <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2">
              <span className="w-28 shrink-0 text-ink-soft">{when(r.at)}</span>
              <span className="font-mono text-xs text-ink">{r.ip}</span>
              <span className="text-ink">{r.path}</span>
              <span className="tabular-nums text-ink" title="Time the page was in view">{r.status === "na" ? "" : dur(r.active_ms)}</span>
              <Status s={r.status} last={r.last_ping_at} />
              <span className="ml-auto text-xs text-ink-soft">{place(r)} · {r.device}{r.name ? ` · ${r.name}` : ""}</span>
            </li>
          ))}
          {!recent.length && <li className="px-4 py-3 text-ink-soft">Nothing yet.</li>}
        </ul>
      </section>
    </div>
  );
}

/** One demo page view: how long it was watched, how far it got, and each step's time in the order reached. */
function DemoView({ r }: { r: VisitRow }) {
  const d = r.demo, unit = r.path === "/demo" ? "chapter" : "step";
  return (
    <li className="space-y-1 px-4 py-2.5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-28 shrink-0 text-ink-soft">{when(r.at)}</span>
        <b className="text-ink">{r.demo_name}</b>
        <span className="font-mono text-xs text-ink">{r.ip}</span>
        <Status s={r.status} last={r.last_ping_at} />
        <span className="ml-auto text-xs text-ink-soft">{place(r)} · {r.device}{r.name ? ` · ${r.name}` : ""}</span>
      </p>
      {!d || !d.steps.length ? <p className="text-ink">Opened, not started · on the page {dur(r.active_ms)}</p>
        : (
          <>
            <p className="text-ink"><b>Watched {dur(d.watchedMs)}</b> <span className="text-ink-soft">({dur(d.playingMs)} playing)</span> · {d.done ? "Watched to the end" : `Reached ${unit} ${d.furthest} of ${d.total}`} · {d.steps.length} of {d.total} {unit}s seen</p>
            <ol aria-label={`${unit}s, in the order reached`} className="flex flex-wrap items-center gap-1 text-xs">
              {d.steps.map((x, k) => (
                <li key={x.n} className="flex items-center gap-1">
                  {k > 0 && <span aria-hidden className="text-ink-soft">→</span>}
                  <span className={cx("rounded-full border px-2 py-0.5", x.n === d.current && r.status === "here" ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line text-ink")}>{x.title} <b className="tabular-nums">{dur(x.ms)}</b></span>
                </li>
              ))}
            </ol>
          </>
        )}
    </li>
  );
}

/** One browser tab: when it started, who, the pages in order, the time in view, and how it stands now. */
function SessionLine({ r }: { r: SessionRow }) {
  return (
    <tr className="border-t border-paper-line align-top">
      <td className="px-4 py-2 text-ink-soft">{when(r.started)}</td>
      <td className="py-2 text-ink"><span className="font-mono text-xs">{r.ip}</span><div className="text-[11px] text-ink-soft">{place(r)} · {r.device}{r.name ? ` · ${r.name}` : ""}</div></td>
      <td className="py-2"><div className="flex max-w-[340px] flex-wrap items-center gap-1 text-xs text-ink">{r.pages.slice(0, 12).map((p, k) => <span key={k} className="flex items-center gap-1">{k > 0 && <span aria-hidden className="text-ink-soft">→</span>}<PathChip p={p} /></span>)}{r.pages.length > 12 && <span className="text-ink-soft">+{r.pages.length - 12} more</span>}</div></td>
      <td className="py-2 tabular-nums text-ink">{dur(r.time_ms)}<div className="text-[11px] text-ink-soft">{r.views} page{r.views === 1 ? "" : "s"}</div></td>
      <td className="py-2 pr-4"><Status s={r.status} last={r.last_ping_at} /></td>
    </tr>
  );
}
