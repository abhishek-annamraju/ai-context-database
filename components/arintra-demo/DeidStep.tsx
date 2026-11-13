"use client";
/** Step 2: every identifier in Ravi's note found, replaced, double-checked and approved before anything is learned. */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { PHI_LABEL, SAFE_HARBOR, type PhiType } from "@/lib/demos/arintra/deid";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Head, Marked, Panel, StatusStrip, T } from "./Parts";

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
  const dos = n.spans.find((s) => s.type === "DATE" && s.token.includes("month kept"));
  const rel = n.spans.find((s) => s.type === "DATE" && s.token.includes("days"));
  const total = Math.round(m.deid.total * (approved ? 1 : progress(e, ACT, 900)));
  return (
    <div className="flex flex-col gap-3">
      <Head n={2} sub={<>Before anything is learned, every document passes through de-identification. Based on the HIPAA Safe Harbor list of 18 identifiers. <T k="PHI" /> never reaches the knowledge.</>} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={<>Raw note <span className="font-normal normal-case tracking-normal text-bad">· identifiers in red</span></>} x={a} cue="raw">
          <Marked raw={n.raw} spans={a === -Infinity ? [] : shown} className="max-h-[300px] overflow-y-auto rounded-xl bg-paper p-2.5" label="Raw note with identifiers marked" />
          <p className="mt-1.5 text-xs text-ink" style={reveal(a, ACT)}><b>{n.spans.filter((s) => s.pass === 1).length}</b> identifiers found in this one note{d >= ACT ? ", plus 1 from the second pass" : ""}.</p>
        </Panel>
        <Panel title={<>De-identified note <span className="font-normal normal-case tracking-normal text-tint-violet-ink">· tokens</span></>} x={b} cue="clean">
          <div style={reveal(b, 300)}>
            <Marked raw={n.raw} spans={shown} clean approved={approved} className="max-h-[300px] overflow-y-auto rounded-xl bg-paper p-2.5" label="De-identified note" />
          </div>
          <p className="mt-1.5 text-xs text-ink" style={reveal(b, 700)}>Clinicians become a stable code, <code className="font-mono">[CLINICIAN-A]</code>, so doctor patterns can be learned without linking a doctor to a patient.</p>
        </Panel>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Identifier types, all sources" x={b}>
          <ul className="space-y-1 text-xs" aria-label="Identifier types">
            {types.map(([t, k]) => (
              <li key={t} className="flex items-baseline justify-between gap-2"><span className="min-w-0 text-ink">{PHI_LABEL[t]} <span className="text-ink-soft">({SAFE_HARBOR[t]})</span></span><b className="shrink-0 tabular-nums text-ink">{k}</b></li>
            ))}
          </ul>
        </Panel>
        <Panel title="Dates: keep only what coding needs" x={c} cue="dates">
          <ul className="space-y-1.5 text-xs text-ink">
            <li><b>Date of service</b> {dos?.text} → <code className="font-mono text-tint-violet-ink">2026-11</code>. The month picks the right code set and rule versions.</li>
            <li><b>Lab date</b> {rel?.text} → <code className="font-mono text-tint-violet-ink">7 days before visit</code>. Shifted, so the order of events survives.</li>
            <li><b>Date of birth</b> removed. The note already gives age 65; ages over 89 would be grouped.</li>
          </ul>
        </Panel>
        <Panel title="Residual risk check and approval" x={d === -Infinity ? e : d} cue="residual">
          <p className="text-xs text-ink">A second pass reads free text for names next to words like wife, son or neighbor.</p>
          {residual && (
            <p className="mt-1.5 rounded-lg bg-tint-amber-soft px-2.5 py-1.5 text-xs text-tint-amber-ink" style={reveal(d, ACT)}>
              Caught: “per wife <b>{residual.text}</b>”. A relative&apos;s name pass 1 missed. Suggested: <code className="font-mono">[RELATIVE]</code>.
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2" style={reveal(e === -Infinity && d === -Infinity ? -Infinity : Infinity, 0)}>
            <button type="button" data-cue="approve-phi" onClick={() => { onPause(); setMine(true); }} disabled={approved}
              className={cx("min-h-[34px] rounded-lg px-3 text-xs font-semibold", approved ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white hover:bg-brand-deep")}>{approved ? "✓ Approved by reviewer" : "Reviewer: approve"}</button>
            <span className="text-xs text-ink-soft">2 edge cases: the relative&apos;s name, and the clinician code.</span>
          </div>
        </Panel>
      </div>
      <section className="rounded-2xl border-2 border-tint-teal-line bg-tint-teal-soft px-3 py-2.5 text-sm text-tint-teal-ink">
        <b>The context layer stores rules and patterns, never patient stories.</b> Patient data stays inside the hospital&apos;s secure environment. Sensitive steps can run on locally hosted models, and only de-identified text ever reaches third-party models.
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2" style={reveal(e, ACT + 300)}>
        <StatusStrip status={Object.fromEntries(["EHR", "Coder log", "Billing", "Payer policy", "Standards"].map((k) => [k, approved ? "De-identified" : "Raw"]))} />
        <p className="text-sm font-semibold text-ink" role="status">{total} identifiers removed across all sources</p>
      </div>
    </div>
  );
}
