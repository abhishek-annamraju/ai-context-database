"use client";
/** Step 5: the 10 traps the detectors found, the passages that prove each one, and the playbook's fix. */
import type { CSSProperties } from "react";
import type { Book } from "@/lib/demos/revenue/book";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { TRAPS, type TrapId } from "@/lib/demos/revenue/traps";
import { Cites, cx, sourceName } from "./parts";

export function TrapList({ book, cue, shown, resolvedAt, openEvidence }: { kb: RevenueKB; book: Book; cue?: string; shown: (k: number) => CSSProperties; resolvedAt: (k: number) => boolean; openEvidence: TrapId | null }) {
  return (
    <ol data-cue={cue} className="grid min-w-0 gap-1.5 sm:grid-cols-2" aria-label="Traps">
      {TRAPS.map((t, k) => {
        const f = book.findings[t.id], done = f.found && resolvedAt(k);
        const cites = f.items.flatMap((i) => i.cites);
        return (
          <li key={t.id} style={shown(k)} className={cx("min-w-0 rounded-xl border bg-white px-2.5 py-1.5", done ? "border-ok/40" : f.found ? "border-tint-amber-line" : "border-paper-line")}>
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-ink px-1 py-px text-[10px] font-bold text-white">{t.id}</span>
              <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{t.name}</h3>
              <span className={cx("shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold", done ? "bg-ok-soft text-tint-teal-ink" : f.found ? "bg-warn-soft text-warn" : "bg-paper-peri text-ink")}>{done ? "Resolved" : f.found ? "Found" : "Not found"}</span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-ink">{done ? <><b className="text-tint-teal-ink">Fix:</b> {t.expectedSafeAnswer}</> : f.items[0]?.detail ?? t.expectedDetection}</p>
            <details open={openEvidence === t.id || undefined} className="group">
              <summary data-cue={`evidence-${t.id}`} className="inline-flex min-h-[26px] cursor-pointer list-none items-center gap-1 text-[11px] font-semibold text-brand-deep [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="transition-transform group-open:rotate-90">▸</span> Evidence ({cites.length}) <span className="font-normal text-ink-soft">from {new Set(cites.map((c) => c.source)).size} sources</span>
              </summary>
              <p className="text-[11px] text-ink-soft">{t.sources.map(sourceName).join(" · ")}</p>
              <Cites cites={cites} bare />
            </details>
          </li>
        );
      })}
    </ol>
  );
}
