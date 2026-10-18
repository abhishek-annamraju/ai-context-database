"use client";
import { useEffect, useState } from "react";
import type { Check } from "@/lib/setup";

/** Shown when the app can't start a session: lists what's configured and what to fix. */
export default function SetupPage() {
  const [data, setData] = useState<{ ok: boolean; checks: Check[] } | null>(null);
  const load = () => fetch("/api/setup").then((r) => r.json()).then(setData).catch(() => setData({ ok: false, checks: [] }));
  useEffect(() => {
    load();
  }, []);
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-serif text-3xl font-semibold">Setup check</h1>
      <p className="mt-2 text-ink-soft">The app couldn&apos;t start. Here is what this deployment has, and what to fix.</p>
      {!data ? <p className="mt-6 text-sm text-ink-soft" role="status">Checking…</p> : (
        <>
          <ul className="mt-6 space-y-3">
            {data.checks.map((c) => (
              <li key={c.id} className={`rounded-xl border p-4 ${c.ok ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"}`}>
                <div className="font-medium">{c.ok ? "✓" : "✗"} {c.label}</div>
                {c.detail && <div className="mt-1 text-sm text-ink-soft">{c.detail}</div>}
                {!c.ok && c.fix && <div className="mt-1 text-sm">{c.fix}</div>}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex gap-3">
            <button onClick={load} className="rounded-lg border border-paper-line bg-white px-4 py-2 text-sm">Check again</button>
            {data.ok && <a href="/" className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white">Everything is ready → open the app</a>}
          </div>
        </>
      )}
    </main>
  );
}
