"use client";
/** An "I don't know" case: what the assistant says, what is missing, who owns it, and what generic AI guessed. */
import type { Answer } from "@/lib/demos/revenue/answer";
import { GapNote, Lines } from "./parts";

export function AbstainCard({ question, grounded, generic }: { question: string; grounded: Answer; generic: Answer }) {
  return (
    <article className="min-w-0 rounded-2xl border border-tint-violet-line bg-white p-4 shadow-card" data-testid="abstain-card">
      <h3 className="font-semibold text-ink">“{question}”</h3>
      <div className="mt-2"><Lines lines={grounded.lines.slice(0, 3)} compact label="What the assistant says" /></div>
      <div className="mt-2 space-y-2">{grounded.abstentions.length ? grounded.abstentions.map((a) => <GapNote key={a.topic} x={a} />) : <p className="rounded-lg bg-ok-soft px-3 py-2 text-sm text-tint-teal-ink">An approved rule now answers this.</p>}</div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-faint">Generic AI guessed</p>
      <p className="mt-0.5 rounded-lg bg-paper px-3 py-2 text-sm text-ink-soft line-through decoration-bad/60">{generic.lines[0]?.text}</p>
    </article>
  );
}
