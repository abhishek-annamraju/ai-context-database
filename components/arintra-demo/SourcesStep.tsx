"use client";
/** Step 1: the five sources, loaded one at a time, each with what it holds, its size, its date and its status. */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { day } from "@/lib/demos/arintra/types";
import { Chip, Head, StatusChip, T } from "./Parts";

const ICON: Record<string, string> = { ehr: "🏥", coders: "🧑‍💻", billing: "🧾", payer: "📜", standards: "🏛️" };
const LOAD_MS = 850;

export function SourcesStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[1], scene);
  const a = at("src-cards"), b = at("src-load"), c = at("src-status");
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const startOf = (k: number) => ACT + k * LOAD_MS;
  const loaded = (id: string, k: number) => mine[id] || b >= startOf(k) + 600;
  const fill = (id: string, k: number) => (mine[id] ? 1 : progress(b, startOf(k), 600));
  const n = m.sources.filter((s, k) => loaded(s.id, k)).length;
  const records = m.sources.reduce((x, s) => x + s.records, 0);
  return (
    <div className="flex flex-col gap-3">
      <Head n={1} sub="Lakeview Regional Health and Summit Health Plan, both made up. Load each source, one at a time." />
      <p className="rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs text-ink lg:text-sm"><b>Scope: outpatient primary care only.</b> ED and radiology are already being automated by EHR vendors, so the hard, valuable work is in complex outpatient and specialty coding.</p>
      <ul data-cue="sources" aria-label="Sources" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {m.sources.map((s, k) => {
          const on = loaded(s.id, k), f = fill(s.id, k);
          return (
            <li key={s.id} style={reveal(a, k * 120)} className={cx("flex min-w-0 flex-col rounded-2xl border-2 bg-white p-3 shadow-card transition-colors", on ? "border-brand/40" : "border-paper-line")}>
              <div className="flex items-start gap-2.5">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-xl">{ICON[s.id]}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold leading-snug text-ink">{k + 1}. {s.name}</h3>
                  <p className="text-xs text-ink-soft">{s.kind}</p>
                </div>
                <StatusChip s={on ? "Raw" : "Not loaded"} cue={`status-${s.id}`} />
              </div>
              <ul className="mt-2 space-y-0.5 text-xs text-ink">{s.contains.map((x) => <li key={x}>• {x}</li>)}</ul>
              <div className="mt-auto pt-2">
                <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-paper-line"><span className="block h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${f * 100}%` }} /></span>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {on ? (
                    <span className="text-ink"><b>{s.records}</b> records · updated {day(s.updated)} · {s.phi ? <Chip tone="rose">{s.phi} identifiers to remove</Chip> : <Chip tone="teal">No patient data</Chip>}</span>
                  ) : <span className="text-ink-soft">{s.files.length} file{s.files.length > 1 ? "s" : ""}</span>}
                  <button type="button" data-cue={`load-${s.id}`} disabled={on} onClick={() => { onPause(); setMine((x) => ({ ...x, [s.id]: true })); }}
                    className={cx("min-h-[32px] rounded-lg px-3 text-xs font-semibold", on ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white hover:bg-brand-deep")}>{on ? "✓ Loaded" : "Load"}</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div data-cue="legend" className="flex flex-wrap items-center gap-2 rounded-xl border border-paper-line bg-white px-3 py-2 text-xs text-ink" style={reveal(c === -Infinity ? -Infinity : Infinity, 0)}>
        <b>Status:</b> <StatusChip s="Raw" /><span aria-hidden>→</span><StatusChip s="De-identified" /><span className="text-ink-soft">(Step 2)</span><span aria-hidden>→</span><StatusChip s="Processed" /><span aria-hidden>→</span><StatusChip s="Live" /><span className="text-ink-soft">(Step 3)</span>
      </div>
      <p className="text-xs text-ink-soft" role="status">{n} of {m.sources.length} sources loaded{n === m.sources.length ? `, ${records} records. Next: remove patient identity (` : ""}{n === m.sources.length && <T k="PHI" />}{n === m.sources.length ? ")." : "."}</p>
    </div>
  );
}
