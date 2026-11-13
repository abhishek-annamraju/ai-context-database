"use client";
/** Step 7: four kinds of feedback flow back, de-identified first, through guardrails and human approval; then Ravi's chart is re-run. */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { DEFAULT_THRESHOLD, route } from "@/lib/demos/arintra/gate";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Chip, Head, Marked, Panel } from "./Parts";

const ICON: Record<string, string> = { coder_edit: "✍️", denial: "🧾", appeal_won: "🏆", doctor_answer: "🩺" };
const SCENE: Record<string, ASceneId> = { F1: "f-edit", F2: "f-denial", F3: "f-appeal", F4: "f-doctor" };
const GUARD_TONE = { held: "amber", blocked: "rose", flagged: "violet" } as const;

export function FeedbackStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[7], scene);
  const g = at("f-guard"), r = at("f-replay");
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const ravi = m.queue.find((x) => x.id === "CH-2200")!;
  const before = route(ravi, DEFAULT_THRESHOLD), after = route({ ...ravi, signals: ravi.signals.filter((s) => s !== "query_open") }, DEFAULT_THRESHOLD);
  const hfBefore = m.context.find((c) => c.id === "c-hf")!, hfAfter = m.replay.find((c) => c.id === "c-hf")!;
  return (
    <div className="flex flex-col gap-3">
      <Head n={7} sub="Coder edits, denials, appeals and doctor answers come back. Each is de-identified, checked by guardrails and approved before it changes a rule." />
      <ul className="grid gap-2.5 lg:grid-cols-2" aria-label="Feedback">
        {m.feedback.items.map((f) => {
          const x = at(SCENE[f.id]), done = ok[f.id] || x >= ACT + 1400;
          return (
            <li key={f.id} data-cue={`fb-${f.id}`} className={cx("min-w-0 rounded-2xl border p-3 text-xs transition-colors", x !== -Infinity && x !== Infinity ? "border-brand/50 bg-white shadow-lift" : x === Infinity ? "border-paper-line bg-white" : "border-dashed border-paper-edge bg-paper")}>
              <p className="flex flex-wrap items-center gap-1.5"><span aria-hidden className="text-base">{ICON[f.kind]}</span><b className="text-sm text-ink">{f.title}</b><Chip tone="violet">{f.removed} identifiers removed</Chip></p>
              <Marked raw={f.raw} spans={f.spans} className="mt-1.5 max-h-[70px] overflow-y-auto rounded-lg bg-paper p-2" label={`${f.title}, raw`} />
              <p className="mt-1 text-ink-soft">↓ de-identified</p>
              <Marked raw={f.raw} spans={f.spans} clean className="max-h-[70px] overflow-y-auto rounded-lg bg-paper p-2" label={`${f.title}, de-identified`} />
              <p className="mt-1.5 text-ink"><b>Suggested update:</b> {f.effect === "new" ? "new card" : "rule strengthened"}: {f.summary} {f.detail}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-ink"><b>Guardrail:</b> {f.gate} {f.passes && <Chip tone="teal">passes</Chip>}</p>
              <button type="button" onClick={() => { onPause(); setOk((s) => ({ ...s, [f.id]: true })); }} disabled={done}
                className={cx("mt-1.5 min-h-[30px] rounded-lg px-3 font-semibold", done ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{done ? "✓ Approved and published" : "Approve and publish"}</button>
            </li>
          );
        })}
      </ul>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Guardrails against bad learning" x={g} cue="guardrails">
          <ul className="space-y-1.5 text-xs">
            {m.feedback.guards.map((x, k) => (
              <li key={x.id} style={reveal(g, k * 300)} className="rounded-xl border border-paper-line bg-white px-2.5 py-1.5">
                <p className="flex flex-wrap items-center gap-1.5"><b className="text-ink">{x.title}</b><Chip tone={GUARD_TONE[x.outcome]}>{x.outcome}</Chip></p>
                <p className="text-ink-soft">{x.text}</p>
                <p className="mt-0.5 font-semibold text-ink">{x.verdict}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Before vs after: re-run Ravi's chart" x={r} cue="replay">
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-paper-line bg-paper p-2.5">
              <p className="font-bold uppercase tracking-wider text-ink-soft">Before</p>
              <p className="mt-1 text-ink">Heart failure: <b>{hfBefore.label}</b></p>
              <p className="mt-1 text-ink">Route: <Chip tone="amber">Send to coder</Chip> <span className="text-ink-soft">({before.reason})</span></p>
            </div>
            <div className="rounded-xl border border-ok/40 bg-ok-soft/40 p-2.5" style={reveal(r, ACT)}>
              <p className="font-bold uppercase tracking-wider text-tint-teal-ink">After Dr. Meera&apos;s answer</p>
              <p className="mt-1 text-ink">Heart failure: <code className="font-mono font-bold">{hfAfter.code}</code> {hfAfter.label} <Chip tone="teal">HCC</Chip></p>
              <p className="mt-1 text-ink">Route: <Chip tone="teal">Auto-send to billing</Chip> <span className="text-ink-soft">(confidence {after.conf.toFixed(2)})</span></p>
            </div>
          </div>
          <p className="mt-2 text-xs text-ink" style={reveal(r, ACT + 600)}>Next time Dr. Meera writes heart failure with no type, the query is pre-filled with her usual answer. It still waits for her to confirm.</p>
        </Panel>
      </div>
    </div>
  );
}
