"use client";
/** Step 2: every identifier in Ravi's note found, replaced, double-checked and approved before anything is learned. */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { PHI_LABEL, SAFE_HARBOR, type PhiType } from "@/lib/demos/arintra/deid";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { FILL, Head, Marked, Panel, SCREEN, StatusStrip, T } from "./Parts";

export function DeidStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[2], scene);
  const a = at("phi-raw"), b = at("phi-clean"), c = at("phi-dates"), d = at("phi-residual"), e = at("phi-approve");
  const [mine, setMine] = useState(false);
  const approved = mine || e >= ACT;
  const n = m.deid.note;
  // Pass 1 shows first; the residual catch appears once the second pass runs.
  const shown = n.spans.filter((s) => s.pass === 1 || d >= ACT);
  const residual = n.spans.find((s) => s.pass === 2);
  const types = Object.entries(m.deid.byType).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0)) as [PhiType, number][];
  const dosAt = shown.findIndex((s) => s.type === "DATE" && s.token.includes("month kept"));
  const relAt = shown.findIndex((s) => s.type === "DATE" && s.token.includes("days"));
  const resAt = shown.findIndex((s) => s.pass === 2);
  // Each moment keeps the identifier it talks about in view inside the note boxes.
  const focus = scene === "phi-dates" ? relAt : scene === "phi-residual" || scene === "phi-approve" ? resAt : 0;
  const dos = shown[dosAt], rel = shown[relAt];
  const total = Math.round(m.deid.total * (approved ? 1 : progress(b, 300, 1500)));
  return (
    <div className={SCREEN}>
      <Head n={2} sub={<>Before anything is learned, every document is de-identified, based on the HIPAA Safe Harbor list of 18 identifiers. <T k="PHI" /> never reaches the knowledge.</>} />
      <div className={cx("grid gap-2 sm:auto-rows-[minmax(0,1fr)] lg:grid-cols-2", FILL)}>
        <Panel title={<>Raw note <span className="font-normal normal-case tracking-normal text-bad">· identifiers in red</span></>} x={a} cue="raw" className="flex min-h-0 flex-col">
          <Marked raw={n.raw} spans={a === -Infinity ? [] : shown} focus={focus} className="h-32 rounded-xl bg-paper p-2 sm:h-auto sm:min-h-0 sm:flex-1" label="Raw note with identifiers marked" />
          <p className="mt-1 text-xs text-ink" style={reveal(a, ACT)}><b>{n.spans.filter((s) => s.pass === 1).length}</b> identifiers found in this one note{d >= ACT ? ", plus 1 from the second pass" : ""}.</p>
        </Panel>
        <Panel title={<>De-identified note <span className="font-normal normal-case tracking-normal text-tint-violet-ink">· tokens</span></>} x={b} cue="clean" className="flex min-h-0 flex-col">
          <div className="flex min-h-0 flex-1 flex-col" style={reveal(b, 300)}>
            <Marked raw={n.raw} spans={shown} clean approved={approved} focus={focus} className="h-32 rounded-xl bg-paper p-2 sm:h-auto sm:min-h-0 sm:flex-1" label="De-identified note" />
          </div>
          <p className="mt-1 text-xs text-ink" style={reveal(b, 700)}>Clinicians become a stable code, <code className="font-mono">[CLINICIAN-A]</code>, so doctor patterns can be learned without linking a doctor to a patient.</p>
        </Panel>
      </div>
      <div className="grid shrink-0 gap-2 lg:grid-cols-3">
        <Panel title="Identifier types, all sources" x={b}>
          <ul className="flex flex-wrap gap-1 text-[11px]" aria-label="Identifier types">
            {types.map(([t, k]) => <li key={t} title={SAFE_HARBOR[t]} className="rounded-full border border-paper-line bg-white px-2 py-0.5 text-ink">{PHI_LABEL[t]} <b className="tabular-nums">{k}</b></li>)}
          </ul>
        </Panel>
        <Panel title="Dates: keep only what coding needs" x={c} cue="dates">
          <ul className="space-y-0.5 text-[11px] text-ink">
            <li><b>Visit</b> {dos?.text} → <code className="font-mono text-tint-violet-ink">2026-11</code>: the month picks the code set.</li>
            <li><b>Lab date</b> {rel?.text} → <code className="font-mono text-tint-violet-ink">7 days before</code>: order of events kept.</li>
            <li><b>Date of birth</b> removed; the note already gives age 65.</li>
          </ul>
        </Panel>
        <Panel title="Residual risk check and approval" x={d === -Infinity ? e : d} cue="residual">
          {residual && d >= ACT
            ? <p className="rounded-lg bg-tint-amber-soft px-2 py-1 text-[11px] text-tint-amber-ink">Second pass caught “per wife <b>{residual.text}</b>”, a relative&apos;s name pass 1 missed. Suggested: <code className="font-mono">[RELATIVE]</code>.</p>
            : <p className="text-[11px] text-ink">A second pass reads free text for names next to words like wife, son or neighbor.</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button type="button" data-cue="approve-phi" onClick={() => { onPause(); setMine(true); }} disabled={approved}
              className={cx("min-h-[30px] rounded-lg px-3 text-xs font-semibold", approved ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white hover:bg-brand-deep")}>{approved ? "✓ Approved by reviewer" : "Reviewer: approve"}</button>
            <span className="text-[11px] text-ink-soft">2 edge cases to review</span>
          </div>
        </Panel>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border-2 border-tint-teal-line bg-tint-teal-soft px-3 py-1.5 text-xs text-tint-teal-ink">
        <span className="min-w-0 flex-1"><b>The context layer stores rules and patterns, never patient stories.</b> Patient data stays inside the hospital&apos;s secure environment. Sensitive steps can run on locally hosted models, and only de-identified text ever reaches third-party models.</span>
        <b className="shrink-0 text-ink" role="status">{total} identifiers removed across all sources</b>
      </div>
      {/* The wrapper clips the strip's slide-in so it never adds a scroll. */}
      <div className="shrink-0 overflow-hidden">
        <div style={reveal(e, ACT + 300)}>
          <StatusStrip status={Object.fromEntries(["EHR", "Coder log", "Billing", "Payer policy", "Standards"].map((k) => [k, approved ? "De-identified" : "Raw"]))} />
        </div>
      </div>
    </div>
  );
}
