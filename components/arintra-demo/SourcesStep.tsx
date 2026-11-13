"use client";
/** Step 1: the five sources, loaded one at a time, each with what it holds, its size, its date and its status. */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { day } from "@/lib/demos/arintra/types";
import { Chip, Head, SCREEN, StatusChip, T } from "./Parts";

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
    <div className={SCREEN}>
      <Head n={1} sub="Lakeview Regional Health and Summit Health Plan, both made up. Load each source, one at a time." />
      <p className="shrink-0 rounded-xl border border-paper-line bg-paper px-3 py-1.5 text-xs text-ink"><b>Scope: outpatient primary care only.</b> ED and radiology are already being automated by EHR vendors, so the hard, valuable work is in complex outpatient and specialty coding.</p>
      <ul data-cue="sources" aria-label="Sources" className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {m.sources.map((s, k) => {
          const on = loaded(s.id, k), f = fill(s.id, k);
          return (
            <li key={s.id} style={reveal(a, k * 120)} className={cx("flex min-w-0 flex-col rounded-2xl border-2 bg-white p-2.5 shadow-card transition-colors", on ? "border-brand/40" : "border-paper-line")}>
              <div className="flex items-center gap-2">
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-lg">{ICON[s.id]}</span>
                <h3 className="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">{k + 1}. {s.name} <span className="block truncate text-[11px] font-normal text-ink-soft">{s.kind}</span></h3>
                <StatusChip s={on ? "Raw" : "Not loaded"} cue={`status-${s.id}`} />
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-ink">{s.contains.join(" · ")}</p>
              <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-paper-line"><span className="block h-full rounded-full bg-brand transition-[width] duration-200" style={{ width: `${f * 100}%` }} /></span>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                {on ? (
                  <span className="text-ink"><b>{s.records}</b> records · {day(s.updated)} · {s.phi ? <Chip tone="rose">{s.phi} identifiers</Chip> : <Chip tone="teal">No patient data</Chip>}</span>
                ) : <span className="text-ink-soft">{s.files.length} file{s.files.length > 1 ? "s" : ""}</span>}
                <button type="button" data-cue={`load-${s.id}`} disabled={on} onClick={() => { onPause(); setMine((x) => ({ ...x, [s.id]: true })); }}
                  className={cx("min-h-[28px] rounded-lg px-2.5 text-xs font-semibold", on ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white hover:bg-brand-deep")}>{on ? "✓ Loaded" : "Load"}</button>
              </div>
            </li>
          );
        })}
      </ul>
      <div data-cue="legend" className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-paper-line bg-white px-3 py-1.5 text-xs text-ink" style={reveal(c === -Infinity ? -Infinity : Infinity, 0)}>
        <b>Status:</b> <StatusChip s="Raw" /><span aria-hidden>→</span><StatusChip s="De-identified" /><span className="text-ink-soft">(Step 2)</span><span aria-hidden>→</span><StatusChip s="Processed" /><span aria-hidden>→</span><StatusChip s="Live" /><span className="text-ink-soft">(Step 3)</span>
        <span className="ml-auto text-ink-soft" role="status">{n} of {m.sources.length} loaded{n === m.sources.length ? `, ${records} records. Next: remove ` : ""}{n === m.sources.length && <T k="PHI" />}</span>
      </div>
    </div>
  );
}
