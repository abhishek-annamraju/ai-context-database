"use client";
/** Step 1: roles, the question bank, the decision map, the priority matrix and the gaps discovery finds. */
import { useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { Chip, FILL, Head, HevoAdds, SCREEN, type Tone } from "./Parts";

const VIEWS: { id: string; label: string; scene: HSceneId }[] = [
  { id: "roles", label: "Roles", scene: "d-roles" }, { id: "bank", label: "Question bank", scene: "d-bank" },
  { id: "map", label: "Decision map", scene: "d-map" }, { id: "matrix", label: "Priority matrix", scene: "d-matrix" }, { id: "gaps", label: "Gaps found", scene: "d-gaps" },
];
const LEVEL: Record<string, Tone> = { CXO: "violet", Head: "indigo", Mid: "cyan", Junior: "teal" };
const HERO = ["rep-rohan", "mgr-india", "cfo", "de"];
/** Frequency bands for the matrix's x axis. */
const BAND = (f: number) => (f >= 30 ? 4 : f >= 15 ? 3 : f >= 6 ? 2 : f >= 3 ? 1 : 0);

export function DiscoverStep({ scene, m, onPause }: { scene: HSceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[1], scene);
  const [pick, setPick] = useState<string | null>(null);
  const view = VIEWS.find((v) => v.id === pick) ?? VIEWS.find((v) => v.scene === scene) ?? VIEWS[0];
  const x = pick ? Infinity : at(view.scene);
  const d = m.discovery, top = new Set(d.top), rank = new Map(d.top.map((id, k) => [id, k + 1]));
  return (
    <div className={SCREEN}>
      <Head n={1} sub="Discovery decides what to tag, what to watch, who sees what, and what counts as “too late”. It comes before any AI is built." />
      <div role="tablist" aria-label="Discovery" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-paper-line bg-white p-1">
        {VIEWS.map((v) => <button key={v.id} type="button" role="tab" data-cue={v.id} aria-selected={view.id === v.id} onClick={() => { onPause(); setPick(v.id); }} className={cx("min-h-[30px] shrink-0 rounded-lg px-2.5 text-xs font-semibold", view.id === v.id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>{v.label}{v.id === "gaps" && <span className={view.id === v.id ? "text-white" : "text-bad"}> ({d.gaps.length})</span>}</button>)}
      </div>
      <section aria-label={view.label} className={cx("overflow-hidden rounded-2xl border border-brand/40 bg-white p-2.5 text-[11px] shadow-card", FILL)}>
        {view.id === "roles" && (
          <table className="w-full table-fixed text-left">
            <thead className="text-[10px] uppercase tracking-wider text-ink-soft"><tr><th className="w-[17%] pb-1">Role</th><th className="w-[26%] pb-1">Top question</th><th className="w-[21%] pb-1">Decision</th><th className="hidden w-[13%] pb-1 md:table-cell">Cadence</th><th className="hidden w-[23%] pb-1 md:table-cell">“Too late” means</th></tr></thead>
            <tbody>
              {d.roles.map((r, k) => (
                <tr key={r.person} style={reveal(x, k * 120)} className="border-t border-paper-line align-top">
                  <td className="py-[3px] pr-1"><span className="flex flex-wrap items-center gap-1"><b className="text-ink">{r.role}</b><Chip tone={LEVEL[r.level]} className="!px-1.5 !py-0 !text-[9.5px]">{r.level}</Chip></span></td>
                  <td className="py-[3px] pr-1 text-ink">{r.topQuestion}</td><td className="py-[3px] pr-1 text-ink">{r.decision}</td>
                  <td className="hidden py-[3px] pr-1 text-ink-soft md:table-cell">{r.cadence}</td><td className="hidden py-[3px] text-ink-soft md:table-cell">{r.tooLate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view.id === "bank" && (
          <div className="gap-3 sm:columns-2 lg:columns-3">
            {d.roles.map((r, k) => (
              <div key={r.person} className="mb-1.5 break-inside-avoid" style={reveal(x, k * 100)}>
                <p className="font-bold text-ink">{r.role} <span className="font-normal text-ink-soft">· {r.count}</span></p>
                <ul>{r.questions.map((q) => <li key={q} className="truncate text-ink" title={q}>• {q}</li>)}</ul>
              </div>
            ))}
          </div>
        )}
        {view.id === "map" && (
          <table className="w-full table-fixed text-left">
            <thead className="text-[10px] uppercase tracking-wider text-ink-soft"><tr><th className="w-[38%] pb-1">Question</th><th className="w-[27%] pb-1">Decision it drives</th><th className="pb-1">Data it needs</th></tr></thead>
            <tbody>
              {d.decisionMap.filter((q) => HERO.some((h) => q.id.startsWith(h)) && Number(q.id.slice(q.id.lastIndexOf("q") + 1)) <= 3).map((q, k) => (
                <tr key={q.id} style={reveal(x, k * 90)} className="border-t border-paper-line align-top">
                  <td className="truncate py-[3px] pr-1 text-ink" title={q.q}><span className="text-ink-soft">{q.role}:</span> {q.q}</td>
                  <td className="truncate py-[3px] pr-1 text-ink" title={q.decision}>→ {q.decision}</td>
                  <td className="py-[3px]"><span className="flex flex-wrap gap-0.5">{q.data.map((s) => <Chip key={s} tone={s === "Pipeline health" ? "teal" : "ink"} className="!py-0 !text-[10px]">{s}</Chip>)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view.id === "matrix" && (
          <div className="grid h-full gap-2 lg:grid-cols-[1.3fr_1fr]">
            <div className="relative min-h-[180px]" aria-label="Priority matrix: how often a question is asked against its business impact">
              <div className="absolute inset-0 ml-5 mb-4 grid grid-cols-5 grid-rows-5 rounded-lg border border-paper-line bg-paper">
                {Array.from({ length: 25 }, (_, k) => <span key={k} className={cx("border-paper-line", k % 5 < 4 && "border-r", k < 20 && "border-b", (k % 5 >= 2 && Math.floor(k / 5) <= 1) && "bg-tint-amber-soft/60")} />)}
              </div>
              <span className="absolute bottom-0 left-5 right-0 text-center text-[10px] text-ink-soft">How often it&apos;s asked →</span>
              <span className="absolute left-0 top-1/2 -translate-y-1/2 -rotate-90 text-[10px] text-ink-soft">Impact →</span>
              <div aria-hidden className="absolute inset-0 ml-5 mb-4">
                {d.bank.map((q, k) => {
                  const bx = BAND(q.perMonth) + 0.15 + (((k * 37) % 9) / 9) * 0.7, by = q.impact - 1 + 0.15 + (((k * 53) % 7) / 7) * 0.7;
                  return <span key={q.id} title={`${q.role}: ${q.q} (${q.perMonth} a month, impact ${q.impact})`} style={{ left: `${bx * 20}%`, bottom: `${by * 20}%`, transform: "translate(-50%, 50%)", opacity: reveal(x, k * 25).opacity, transition: "opacity 350ms ease-out" }}
                    className={cx("absolute grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold", top.has(q.id) ? "z-10 bg-brand text-white ring-2 ring-white" : "bg-paper-edge text-transparent")}>{rank.get(q.id) ?? ""}</span>;
                })}
              </div>
            </div>
            <ol className="space-y-0.5" aria-label="Top 10 questions">
              {d.top.map((id, k) => { const q = d.bank.find((b) => b.id === id)!; return <li key={id} className="flex gap-1.5" style={reveal(x, 600 + k * 120)}><span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand text-[9px] font-bold text-white">{k + 1}</span><span className="min-w-0 truncate text-ink" title={q.q}><b>{q.role}:</b> {q.q}</span></li>; })}
            </ol>
          </div>
        )}
        {view.id === "gaps" && (
          <ul className="grid gap-2 lg:grid-cols-3">
            {d.gaps.map((g, k) => (
              <li key={g.id} style={reveal(x, k * 500)} className="rounded-xl border-2 border-tint-amber-line bg-tint-amber-soft/50 p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-tint-amber-ink">{g.kind === "owner" ? "No owner" : g.kind === "definition" ? "Two definitions" : "Missing source"}</p>
                <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{g.title}</p>
                <p className="mt-1 text-ink">{g.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="shrink-0 text-[11px] text-ink-soft">{d.roles.length} roles · {d.total} questions · {d.gaps.length} gaps found before any AI is built. This is direct customer engagement turned into a product step.</p>
      <HevoAdds n={1} x={at("d-gaps")} />
    </div>
  );
}
