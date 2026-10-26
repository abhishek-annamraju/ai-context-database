"use client";
/** An "I don't know" case: what the assistant says, what is missing, who owns it, and what generic AI guessed. */
import type { Answer } from "@/lib/demos/revenue/answer";
import { GapNote, Lines, cx } from "./parts";

export function AbstainCard({ question, grounded, generic, compact = false }: { question: string; grounded: Answer; generic: Answer; compact?: boolean }) {
  return (
    <article className={cx("min-w-0 rounded-2xl border border-tint-violet-line bg-white shadow-card", compact ? "p-2.5" : "p-4")} data-testid="abstain-card">
      <h3 className={cx("font-semibold text-ink", compact && "text-sm")}>“{question}”</h3>
      {!compact && <div className="mt-2"><Lines lines={grounded.lines.slice(0, 3)} compact label="What the assistant says" /></div>}
      <div className="mt-2 space-y-2">{grounded.abstentions.length ? grounded.abstentions.map((a) => <GapNote key={a.topic} x={a} compact={compact} />) : <p className="rounded-lg bg-ok-soft px-3 py-2 text-sm text-tint-teal-ink">An approved rule now answers this.</p>}</div>
      <p className={cx("font-semibold uppercase tracking-wide text-ink-faint", compact ? "mt-1.5 text-[10px]" : "mt-3 text-xs")}>Generic AI guessed</p>
      <p className={cx("mt-0.5 rounded-lg bg-paper text-ink-soft line-through decoration-bad/60", compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm")}>{generic.lines[0]?.text}</p>
    </article>
  );
}
