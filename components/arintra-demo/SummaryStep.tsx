"use client";
/** Step 8: plain takeaways and demo counts only. No accuracy or automation numbers. */
import { progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Head, T } from "./Parts";

const TAKEAWAYS = [
  "Patient identity is removed before anything is learned.",
  "Codes follow this hospital's and this payer's real rules, not just general rules.",
  "Every code is explainable and traceable to evidence and rule versions.",
  "Code set and payer updates are versioned and checked for impact.",
  "Coders spend time only on hard charts.",
  "The system learns from coder edits, denials, appeals and doctor answers, with guardrails.",
];

export function SummaryStep({ scene, m }: { scene: ASceneId; m: Model }) {
  const at = useSceneTime(STEP_SCENES[8], scene);
  const a = at("z-takeaways"), b = at("z-counts");
  const f = m.facts;
  const counts: [number, string][] = [
    [f.identifiers, "identifiers removed"], [f.live, "rules live"], [f.updated, "rules updated"],
    [f.learned, "feedback items learned"], [f.blocked, "bad lessons stopped by guardrails"], [f.risks, "denial risks caught in one chart"],
  ];
  return (
    <div className="flex flex-col gap-3">
      <Head n={8} sub="What a living, safe context layer adds to autonomous coding. Demo counts only." />
      <ul data-cue="takeaways" className="grid gap-2 sm:grid-cols-2" aria-label="Takeaways">
        {TAKEAWAYS.map((t, k) => <li key={t} style={reveal(a, k * 250)} className="flex gap-2 rounded-xl border border-paper-line bg-white px-3 py-2 text-sm text-ink shadow-card"><span aria-hidden className="text-tint-teal-ink">✓</span>{t}</li>)}
      </ul>
      <p className="rounded-xl border border-paper-line bg-paper px-3 py-2 text-sm text-ink" style={reveal(a, 1800)}><b>Beyond coding:</b> documentation nudges (<T k="CDI" />), denial prevention, and appeal evidence from the same audit trail.</p>
      <ul data-cue="counts" className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Demo counts">
        {counts.map(([n, l], k) => (
          <li key={l} className="rounded-2xl border border-paper-line bg-white px-3 py-2.5 shadow-card" style={reveal(b, k * 150)}>
            <span className="block font-serif text-3xl font-semibold tabular-nums text-ink">{Math.round(n * progress(b, 200 + k * 150, 700))}</span>
            <span className="text-xs text-ink">{l}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-soft">Counts from this demo&apos;s synthetic data. No accuracy or automation figures are claimed.</p>
    </div>
  );
}
