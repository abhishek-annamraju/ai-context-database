"use client";
/** Step 5: the 10 traps the detectors found, the passages that prove each one, a fix for each, and readiness. */
import { useState } from "react";
import type { Book } from "@/lib/demos/revenue/book";
import { SOURCES } from "@/lib/demos/revenue/data";
import type { LearnedRule } from "@/lib/demos/revenue/glossary";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { FIXES, readiness, type Resolution } from "@/lib/demos/revenue/steps";
import { TRAPS, type TrapId } from "@/lib/demos/revenue/traps";
import { Chip, Cites, Panel, cx, sourceName } from "./parts";

export function TrapList({ kb, book, resolved, onResolve, rules }: { kb: RevenueKB; book: Book; resolved: Partial<Record<TrapId, Resolution>>; onResolve: (id: TrapId, r: Resolution | null) => void; rules: LearnedRule[] }) {
  const ready = readiness(kb, book, resolved, rules, SOURCES);
  const found = TRAPS.filter((t) => book.findings[t.id].found);
  return (
    <div className="space-y-4">
      <Panel tone="brand" title="Readiness" action={<button type="button" onClick={() => found.forEach((t) => !resolved[t.id] && onResolve(t.id, { how: "ai", choice: t.expectedSafeAnswer }))} className="inline-flex min-h-[40px] items-center rounded-xl bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Resolve all with AI</button>}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="text-center" role="status" aria-live="polite">
            <div className="font-serif text-5xl font-semibold text-ink">{ready.score}</div>
            <div className="text-xs text-ink-soft">out of 100</div>
          </div>
          <ul className="min-w-0 flex-1 space-y-1.5">
            {ready.parts.map((p) => (
              <li key={p.label} className="text-sm">
                <div className="flex justify-between gap-2 text-ink"><span>{p.label} <span className="text-ink-soft">({p.weight} points)</span></span><span className="text-ink-soft">{p.detail}</span></div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-paper-line" aria-hidden><div className={cx("h-full rounded-full", p.value >= 0.99 ? "bg-ok" : "bg-brand")} style={{ width: `${Math.max(3, p.value * 100)}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-2 text-sm text-ink-soft">Traps found: <span className="font-semibold text-ink">{found.length} of {TRAPS.length}</span>. Offline, “Resolve with AI” applies the fix the playbook gives. You can choose a different fix by hand.</p>
      </Panel>
      <ol className="grid gap-3 lg:grid-cols-2" aria-label="Traps">
        {TRAPS.map((t) => {
          const f = book.findings[t.id], r = resolved[t.id];
          return (
            <li key={t.id} className={cx("min-w-0 rounded-2xl border bg-white p-4 shadow-card", r ? "border-ok/40" : f.found ? "border-tint-amber-line" : "border-paper-line")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold text-white">{t.id}</span>
                <h3 className="font-semibold text-ink">{t.name}</h3>
                <span className={cx("ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold", r ? "bg-ok-soft text-tint-teal-ink" : f.found ? "bg-warn-soft text-warn" : "bg-paper-peri text-ink")}>{r ? "Resolved" : f.found ? "Found" : "Not found"}</span>
              </div>
              <p className="mt-1 flex flex-wrap gap-1">{t.sources.map((s) => <Chip key={s} tone="indigo">{sourceName(s)}</Chip>)}</p>
              <ul className="mt-2 space-y-1.5">
                {f.items.map((i) => (
                  <li key={i.entity} className="rounded-lg bg-paper px-2.5 py-1.5 text-sm text-ink">
                    <span className="font-semibold">{i.label}:</span> {i.detail}
                    <Cites cites={i.cites} label="Evidence" />
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-ink-soft"><span className="font-semibold text-ink">Safe answer:</span> {t.expectedSafeAnswer}</p>
              {r ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-ok-soft px-2.5 py-1.5 text-sm text-tint-teal-ink">
                  <span>{r.how === "ai" ? "Resolved with AI" : "Resolved by hand"}: {r.choice}</span>
                  <button type="button" onClick={() => onResolve(t.id, null)} className="ml-auto min-h-[32px] rounded-md px-2 text-xs font-semibold underline">Undo</button>
                </div>
              ) : f.found && <Resolve id={t.id} safe={t.expectedSafeAnswer} onResolve={onResolve} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Resolve({ id, safe, onResolve }: { id: TrapId; safe: string; onResolve: (id: TrapId, r: Resolution) => void }) {
  const [manual, setManual] = useState(false);
  const [choice, setChoice] = useState(FIXES[id][0]);
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onResolve(id, { how: "ai", choice: safe })} className="inline-flex min-h-[40px] items-center rounded-xl bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Resolve with AI</button>
        <button type="button" aria-expanded={manual} onClick={() => setManual((m) => !m)} className="inline-flex min-h-[40px] items-center rounded-xl border border-brand/30 bg-white px-3 text-sm font-semibold text-ink hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Resolve manually</button>
      </div>
      {manual && (
        <fieldset className="rounded-lg border border-paper-line p-2.5">
          <legend className="px-1 text-xs font-semibold text-ink">Choose a fix for {id}</legend>
          {FIXES[id].map((f) => (
            <label key={f} className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-ink"><input type="radio" name={`fix-${id}`} checked={choice === f} onChange={() => setChoice(f)} className="accent-brand" />{f}</label>
          ))}
          <button type="button" onClick={() => onResolve(id, { how: "manual", choice })} className="mt-1 inline-flex min-h-[36px] items-center rounded-lg bg-ink px-3 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Apply this fix</button>
        </fieldset>
      )}
    </div>
  );
}
