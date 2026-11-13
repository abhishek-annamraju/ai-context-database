"use client";
/**
 * Step 7: four kinds of feedback flow back, de-identified first, through guardrails and human
 * approval; then Ravi's chart is re-run. A row of tabs shows them all; the focus area shows the one the
 * moment is about, so nothing needs scrolling.
 */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { DEFAULT_THRESHOLD, route } from "@/lib/demos/arintra/gate";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Chip, FILL, Head, Marked, SCREEN } from "./Parts";

const ICON: Record<string, string> = { coder_edit: "✍️", denial: "🧾", appeal_won: "🏆", doctor_answer: "🩺" };
const SCENE: Record<string, ASceneId> = { F1: "f-edit", F2: "f-denial", F3: "f-appeal", F4: "f-doctor", guard: "f-guard", replay: "f-replay" };
const GUARD_TONE = { held: "amber", blocked: "rose", flagged: "violet" } as const;

export function FeedbackStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[7], scene);
  const g = at("f-guard"), r = at("f-replay");
  const [ok, setOk] = useState<Record<string, boolean>>({});
  const [pick, setPick] = useState<string | null>(null);
  const view = pick ?? Object.keys(SCENE).find((k) => SCENE[k] === scene) ?? "F1";
  const ravi = m.queue.find((x) => x.id === "CH-2200")!;
  const before = route(ravi, DEFAULT_THRESHOLD), after = route({ ...ravi, signals: ravi.signals.filter((s) => s !== "query_open") }, DEFAULT_THRESHOLD);
  const hfBefore = m.context.find((c) => c.id === "c-hf")!, hfAfter = m.replay.find((c) => c.id === "c-hf")!;
  const done = (id: string) => ok[id] || at(SCENE[id]) >= ACT + 1400 || at(SCENE[id]) === Infinity;
  const f = m.feedback.items.find((x) => x.id === view);
  const tabs: [string, string][] = [...m.feedback.items.map((x) => [x.id, `${ICON[x.kind]} ${x.title}`] as [string, string]), ["guard", "🚧 Guardrails"], ["replay", "🔁 Replay"]];
  return (
    <div className={SCREEN}>
      <Head n={7} sub="Coder edits, denials, appeals and doctor answers come back. Each is de-identified, checked by guardrails and approved before it changes a rule." />
      <div role="tablist" aria-label="Feedback" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-paper-line bg-white p-1">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" data-cue={id.startsWith("F") ? `fb-${id}` : undefined} aria-selected={view === id} onClick={() => { onPause(); setPick(id); }}
            className={cx("min-h-[30px] shrink-0 rounded-lg px-2.5 text-xs font-semibold", view === id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>
            {label}{id.startsWith("F") && done(id) && <span className={view === id ? "text-white" : "text-tint-teal-ink"}> ✓</span>}
          </button>
        ))}
      </div>
      <section aria-label="Focus" className={cx("rounded-2xl border border-brand/40 bg-white p-2.5 text-xs shadow-card", FILL)}>
        {f && (
          <div className="grid gap-2 lg:grid-cols-2">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5"><span aria-hidden className="text-base">{ICON[f.kind]}</span><b className="text-sm text-ink">{f.title}</b><Chip tone="violet">{f.removed} identifiers removed</Chip></p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">As it arrives</p>
              <Marked raw={f.raw} spans={f.spans} className="rounded-lg bg-paper p-2" label={`${f.title}, raw`} />
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">↓ De-identified first</p>
              <Marked raw={f.raw} spans={f.spans} clean className="rounded-lg bg-paper p-2" label={`${f.title}, de-identified`} />
            </div>
            <div className="min-w-0 space-y-1.5">
              <p className="text-ink"><b>Suggested update:</b> {f.effect === "new" ? "new card" : "rule strengthened"}. {f.summary}</p>
              <p className="text-ink">{f.detail}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-ink"><b>Guardrail:</b> {f.gate} {f.passes && <Chip tone="teal">passes</Chip>}</p>
              <button type="button" onClick={() => { onPause(); setOk((s) => ({ ...s, [f.id]: true })); }} disabled={done(f.id)}
                className={cx("min-h-[30px] rounded-lg px-3 font-semibold", done(f.id) ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{done(f.id) ? "✓ Approved and published" : "Approve and publish"}</button>
            </div>
          </div>
        )}
        {view === "guard" && (
          <div data-cue="guardrails">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft">Guardrails against bad learning</h3>
            <ul className="grid gap-1.5 lg:grid-cols-3">
              {m.feedback.guards.map((x, k) => (
                <li key={x.id} style={reveal(g === -Infinity ? Infinity : g, k * 300)} className="rounded-xl border border-paper-line bg-white px-2.5 py-1.5">
                  <p className="flex flex-wrap items-center gap-1.5"><b className="text-ink">{x.title}</b><Chip tone={GUARD_TONE[x.outcome]}>{x.outcome}</Chip></p>
                  <p className="text-ink-soft">{x.text}</p>
                  <p className="mt-0.5 font-semibold text-ink">{x.verdict}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {view === "replay" && (
          <div data-cue="replay">
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft">Before vs after: re-run Ravi&apos;s chart</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-paper-line bg-paper p-2.5">
                <p className="font-bold uppercase tracking-wider text-ink-soft">Before</p>
                <p className="mt-1 text-ink">Heart failure: <b>{hfBefore.label}</b></p>
                <p className="mt-1 text-ink">Route: <Chip tone="amber">Send to coder</Chip> <span className="text-ink-soft">({before.reason})</span></p>
              </div>
              <div className="rounded-xl border border-ok/40 bg-ok-soft/40 p-2.5" style={reveal(r === -Infinity ? Infinity : r, ACT)}>
                <p className="font-bold uppercase tracking-wider text-tint-teal-ink">After Dr. Meera&apos;s answer</p>
                <p className="mt-1 text-ink">Heart failure: <code className="font-mono font-bold">{hfAfter.code}</code> {hfAfter.label} <Chip tone="teal">HCC</Chip></p>
                <p className="mt-1 text-ink">Route: <Chip tone="teal">Auto-send to billing</Chip> <span className="text-ink-soft">(confidence {after.conf.toFixed(2)})</span></p>
              </div>
            </div>
            <p className="mt-2 text-ink">Next time Dr. Meera writes heart failure with no type, the query is pre-filled with her usual answer. It still waits for her to confirm.</p>
          </div>
        )}
      </section>
    </div>
  );
}
