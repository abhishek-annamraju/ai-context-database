"use client";
import { useApp } from "@/lib/client/store";
import { Button } from "./ui";

type Choice = "up" | "same" | "down";
const LABEL: Record<Choice, string> = { up: "Accuracy goes up", same: "It stays the same", down: "Accuracy goes down" };

/**
 * Think → commit → reveal → explain for the ladder's key moment: what does a document
 * that contradicts an earlier one do to accuracy? The person can always skip.
 */
export interface Dip { term: string; first: string; second: string; resolve: string }
const DRILLING_DIP: Dip = { term: "cost per foot", first: "Finance memo", second: "Ops memo", resolve: "branching Finance vs Ops" };

export function PredictReveal({ before, after, total = 51, dip = DRILLING_DIP, children }: { before: number; after: number; total?: number; dip?: Dip; children: React.ReactNode }) {
  const { ladderPrediction: p, set } = useApp();
  const actual: Choice = after > before ? "up" : after < before ? "down" : "same";
  if (!p) {
    return (
      <div className="rounded-xl border border-paper-line bg-paper p-5">
        <div className="text-xs font-semibold uppercase tracking-widest text-glow">Before you look</div>
        <p className="mt-1 font-serif text-lg">
          With the {dip.first} loaded, {before} of {total} questions are right. Then the {dip.second} arrives and defines <em>{dip.term}</em> the other way. What happens?
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Your prediction">
          {(Object.keys(LABEL) as Choice[]).map((c) => <Button key={c} onClick={() => set({ ladderPrediction: c })}>{LABEL[c]}</Button>)}
        </div>
        <button className="mt-3 text-xs text-ink-soft underline" onClick={() => set({ ladderPrediction: "skipped" })}>Skip, just show me</button>
      </div>
    );
  }
  const right = p === actual;
  return (
    <>
      {p !== "skipped" && (
        <div role="status" className={`mb-4 rounded-xl border px-4 py-3 text-sm ${right ? "border-green-200 bg-green-50 text-ok" : "border-paper-line bg-paper text-ink"}`}>
          <strong>{right ? "✓ Right: it goes down" : `Not quite: it goes ${actual}`}</strong> ({before} → {after}). Adding a source made answers worse, because the two memos now
          conflict and the system refuses to pick a side for “{dip.term}” rather than guess. Resolving the conflict ({dip.resolve}) brings it back up.
          <button className="ml-2 underline" onClick={() => set({ ladderPrediction: null })}>Try again</button>
        </div>
      )}
      {children}
    </>
  );
}
