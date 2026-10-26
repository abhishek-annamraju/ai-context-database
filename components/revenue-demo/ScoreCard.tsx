"use client";
/** The 10 checks for one output: computed by lib/demos/revenue/checks.ts, never typed in. */
import type { Score } from "@/lib/demos/revenue/checks";
import { cx } from "./parts";

/** `shown` counts the score up as the walkthrough reveals it. */
export function ScoreCard({ score, label, shown }: { score: Score; label: string; shown?: number }) {
  const good = score.score >= 9, bad = score.score <= 3;
  return (
    <details className="rounded-xl border border-paper-line bg-white">
      <summary className="flex min-h-[44px] cursor-pointer list-none flex-wrap items-center gap-2 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
        <span className={cx("rounded-full px-2.5 py-0.5 text-sm font-bold", good ? "bg-ok-soft text-tint-teal-ink" : bad ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn")} data-testid={`score-${label}`}>{shown ?? score.score}/{score.total}</span>
        <span className="text-sm font-semibold text-ink">checks passed</span>
        <span className="ml-auto text-xs font-semibold text-brand-deep">See the {score.total} checks</span>
      </summary>
      <ol className="space-y-1 border-t border-paper-line px-3 py-2">
        {score.results.map((r) => (
          <li key={r.id} className="flex gap-2 text-sm">
            <span aria-hidden className={cx("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white", r.pass ? "bg-ok" : "bg-bad")}>{r.pass ? "✓" : "✕"}</span>
            <span className="min-w-0"><span className="font-semibold text-ink">{r.id}. {r.name}</span><span className="sr-only">{r.pass ? ": passed." : ": failed."}</span> <span className="text-ink-soft">{r.why}</span></span>
          </li>
        ))}
      </ol>
    </details>
  );
}
