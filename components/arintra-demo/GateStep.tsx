"use client";
/** Step 6: the confidence gate. Six charts, a threshold slider, and a coder's view of a routed chart. */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { DEFAULT_THRESHOLD, routeAll } from "@/lib/demos/arintra/gate";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Chip, Head, SCREEN } from "./Parts";

const REASONS = ["MDM low: only 1 chronic condition addressed", "Laterality missing", "-25 not supported", "Diagnosis not specific enough", "Other"];

export function GateStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[6], scene);
  const a = at("g-queue"), b = at("g-slider"), c = at("g-coder");
  const [mine, setMine] = useState<number | null>(null);
  const [act, setAct] = useState<{ choice: string; reason: string } | null>(null);
  // The walkthrough lowers the threshold, then raises it, so both trade-offs show.
  const auto = b === -Infinity ? DEFAULT_THRESHOLD : b === Infinity ? DEFAULT_THRESHOLD : b < ACT + 2600
    ? DEFAULT_THRESHOLD - 0.25 * progress(b, ACT, 1400) : 0.55 + 0.4 * progress(b, ACT + 2600, 1600);
  const thr = Math.round((mine ?? auto) * 100) / 100;
  const r = routeAll(m.queue, thr);
  const routed = m.queue.find((x) => x.id === "CH-2204")!;
  const decided = act ?? (c >= ACT + 600 ? { choice: "Edit", reason: REASONS[0] } : null);
  return (
    <div className={SCREEN}>
      <Head n={6} sub="Each chart gets a confidence from the rules it met. Easy charts go to billing; hard ones go to a coder, with a plain reason." />
      <div className="grid shrink-0 gap-2 lg:grid-cols-2">
      <section data-cue="threshold" className="rounded-2xl border border-paper-line bg-white p-2.5 shadow-card">
        <label htmlFor="thr" className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink">
          <span>Confidence threshold: <span className="tabular-nums">{thr.toFixed(2)}</span></span>
          <span className="text-xs font-normal text-ink">Auto-send <b className="tabular-nums">{r.auto}</b> · To a coder <b className="tabular-nums">{r.coder}</b></span>
        </label>
        <input id="thr" type="range" min={0.5} max={0.95} step={0.05} value={thr} onChange={(e) => { onPause(); setMine(Number(e.target.value)); }} className="mt-1 w-full accent-brand" />
        <p className="text-[11px] text-ink">Higher threshold: safer, more coder work. Lower: faster, more denial risk. An open doctor query always goes to a coder.</p>
      </section>
      <section data-cue="coder-view" className={cx("rounded-2xl border bg-white p-2.5 shadow-card transition-opacity", c === -Infinity ? "border-dashed border-paper-edge" : "border-paper-line")}>
        <h3 className="text-sm font-semibold text-ink">Coder view: {routed.label} <span className="font-normal text-ink-soft">· {routed.id}</span></h3>
        <p className="truncate text-[11px] text-ink">AI codes: <span className="font-mono">{routed.codes.join(", ")}</span>. Routed because only 1 chronic condition was addressed.</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {["Approve", "Edit", "Reject"].map((ch) => (
            <button key={ch} type="button" onClick={() => { onPause(); setAct({ choice: ch, reason: decided?.reason ?? REASONS[0] }); }} aria-pressed={decided?.choice === ch}
              className={cx("min-h-[30px] rounded-lg px-2.5 text-xs font-semibold", decided?.choice === ch ? "bg-brand text-white" : "border border-paper-line bg-white text-ink")}>{ch}</button>
          ))}
          <label className="flex items-center gap-1.5 text-xs text-ink">Reason
            <select value={decided?.reason ?? REASONS[0]} onChange={(e) => { onPause(); setAct({ choice: decided?.choice ?? "Edit", reason: e.target.value }); }} className="min-h-[30px] max-w-[11rem] rounded-lg border border-paper-line bg-white px-1.5 text-xs">
              {REASONS.map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
        </div>
        {decided && <p className="mt-1 rounded-lg bg-ok-soft px-2 py-1 text-[11px] font-semibold text-tint-teal-ink" role="status">{decided.choice === "Edit" ? "Edited: 99214 to 99213" : decided.choice === "Approve" ? "Approved as coded" : "Rejected, back to the AI"} · reason: {decided.reason}. This goes back to the context layer (Step 7).</p>}
      </section>
      </div>
      <section data-cue="queue" aria-label="Chart queue" className="shrink-0 rounded-2xl border border-paper-line bg-white p-2 shadow-card">
        <ul className="space-y-1">
          {r.rows.map((x, k) => (
            <li key={x.chart.id} style={reveal(a, k * 150)} className={cx("grid items-center gap-x-2 gap-y-0.5 rounded-lg border px-2 py-1 text-[11px] sm:grid-cols-[1.2fr_1.3fr_auto]", x.to === "auto" ? "border-ok/40 bg-ok-soft/30" : "border-tint-amber-line bg-tint-amber-soft/40")}>
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink" title={x.chart.summary}>{x.chart.label} <span className="font-normal text-ink-soft">· {x.chart.id}</span></p>
                <p className="truncate font-mono text-[10.5px] text-ink">{x.chart.codes.join(", ")}</p>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-ink"><b className="tabular-nums">{x.conf.toFixed(2)}</b><span aria-hidden className="block h-1.5 flex-1 overflow-hidden rounded-full bg-paper-line"><span className={cx("block h-full rounded-full", x.conf >= thr ? "bg-ok" : "bg-warn")} style={{ width: `${x.conf * 100}%` }} /></span></p>
                <p className="truncate text-ink" title={x.reason}>{x.reason}</p>
              </div>
              <span><Chip tone={x.to === "auto" ? "teal" : "amber"}>{x.to === "auto" ? "Auto-send to billing" : "Send to coder"}</Chip></span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
