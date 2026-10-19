"use client";
/**
 * Who visited the site, by IP: unlocked with the visits key (VISITS_KEY on the server) or by an
 * admin account. It stands outside the app shell and needs no session, so opening it doesn't
 * create a guest. See lib/visits.ts.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Stat, cx } from "@/components/ui";
import type { VisitRow, VisitorRow } from "@/lib/visits";

interface View { days: number; totals: { views: number; ips: number; today: number }; visitors: VisitorRow[]; recent: VisitRow[] }
type State = { kind: "loading" } | { kind: "locked"; keyOn: boolean } | { kind: "open"; view: View };

const RANGES = [1, 7, 30, 90];
const when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const place = (r: { country: string | null; city: string | null }) => [r.city, r.country].filter(Boolean).join(", ") || "—";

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
  const rows = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? view.visitors.filter((v) => [v.ip, v.country, v.city, v.device, ...v.pages, ...v.people].some((x) => x?.toLowerCase().includes(f))) : view.visitors;
  }, [view, filter]);
  const csv = () => {
    const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const lines = [["ip", "city", "country", "visits", "first_seen", "last_seen", "device", "pages", "people"], ...rows.map((v) => [v.ip, v.city, v.country, v.visits, v.first_seen, v.last_seen, v.device, v.pages.join(" "), v.people.join(" ")])];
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
        <input id="visits-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by IP, place, page or browser" className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-paper-edge bg-white px-3 text-sm" />
        <Button onClick={csv} disabled={!rows.length}>Download CSV</Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Unique visitors (IPs)" value={view.totals.ips} hint={days === 1 ? "last 24 hours" : `last ${days} days`} />
        <Stat label="Page views" value={view.totals.views} />
        <Stat label="Visitors today" value={view.totals.today} hint="last 24 hours" />
      </div>
      <section aria-labelledby="ips-h" className="rounded-2xl border border-paper-line bg-white shadow-card">
        <h2 id="ips-h" className="border-b border-paper-line px-4 py-3 font-semibold text-ink">By IP address <span className="font-normal text-ink-soft">· {rows.length}</span></h2>
        {!rows.length ? <p className="px-4 py-4 text-sm text-ink-soft">No visits in this period.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm" aria-label="Visitors by IP">
              <thead className="text-left text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-2">IP</th><th>Location</th><th>Visits</th><th>Pages</th><th>Browser</th><th>First seen</th><th>Last seen</th></tr></thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.ip} className="border-t border-paper-line align-top">
                    <td className="px-4 py-2 font-mono text-xs text-ink">{v.ip}{v.people.length > 0 && <div className="mt-0.5 font-sans text-[11px] text-ink-soft">{v.people.join(", ")}</div>}</td>
                    <td className="py-2 text-ink">{place(v)}</td>
                    <td className="py-2 font-semibold tabular-nums text-ink">{v.visits}</td>
                    <td className="py-2"><div className="flex max-w-[260px] flex-wrap gap-1">{v.pages.map((p) => <Badge key={p}>{p}</Badge>)}</div></td>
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
          {view.recent.map((r, k) => (
            <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2">
              <span className="w-28 shrink-0 text-ink-soft">{when(r.at)}</span>
              <span className="font-mono text-xs text-ink">{r.ip}</span>
              <span className="text-ink">{r.path}</span>
              <span className="ml-auto text-xs text-ink-soft">{place(r)} · {r.device}{r.name ? ` · ${r.name}` : ""}</span>
            </li>
          ))}
          {!view.recent.length && <li className="px-4 py-3 text-ink-soft">Nothing yet.</li>}
        </ul>
      </section>
    </div>
  );
}
