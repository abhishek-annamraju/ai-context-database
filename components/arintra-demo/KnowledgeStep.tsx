"use client";
/**
 * Step 3: de-identified rows become knowledge cards: clean, classify, extract, link evidence, resolve
 * conflicts, human approval. The pipeline stays on top; below it, one focus area shows what the moment
 * is about (the patterns, the conflict, the approvals, then the live cards), so nothing needs scrolling.
 */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/arintra/model";
import { PRIORITY, type Card } from "@/lib/demos/arintra/pipeline";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { day } from "@/lib/demos/arintra/types";
import { ruleFor } from "@/lib/demos/arintra/versions";
import { Chip, FILL, Head, SCREEN, StatusStrip } from "./Parts";

type Decision = "Approved" | "Rejected" | "Retired" | "Pending";
type View = "patterns" | "conflict" | "cards";
const TYPE_TONE: Record<Card["type"], "rose" | "violet" | "cyan" | "amber" | "teal" | "indigo"> = { "Payer rule": "rose", "Standard rule": "indigo", "Hospital policy": "cyan", "Coder pattern": "amber", "Denial pattern": "violet", "Doctor pattern": "teal" };
const VIEW_OF: Record<string, View> = { "k-pipeline": "patterns", "k-patterns": "patterns", "k-conflict": "conflict", "k-approve": "patterns", "k-cards": "cards" };

export function KnowledgeStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[3], scene);
  const a = at("k-pipeline"), b = at("k-patterns"), c = at("k-conflict"), d = at("k-approve");
  const p = m.pipeline;
  const cards = m.cards.filter((x) => !["appeal-25", "meera-hf-answers"].includes(x.key));
  const [mine, setMine] = useState<Record<string, Decision>>({});
  const [pick, setPick] = useState<View | null>(null);
  const view = pick ?? VIEW_OF[scene] ?? "patterns";
  const confirmed = mine["conflict"] === "Approved" || c >= ACT + 600;
  const decision = (x: Card, k: number): Decision => {
    if (mine[x.key]) return mine[x.key];
    if (x.status === "Retired") return confirmed ? "Retired" : "Pending";
    if (d < ACT + k * 220) return "Pending";
    return x.status === "Rejected" ? "Rejected" : "Approved";
  };
  const live = cards.filter((x, k) => decision(x, k) === "Approved");
  const set = (key: string, v: Decision) => { onPause(); setMine((s) => ({ ...s, [key]: v })); };
  const tabs: [View, string][] = [["patterns", `Suggested patterns (${cards.length})`], ["conflict", "Resolve a conflict"], ["cards", `Live cards (${live.length})`]];
  return (
    <div className={SCREEN}>
      <Head n={3} sub="AI suggests every rule and pattern; a human approves. Only approved rules go live." />
      <ol data-cue="pipeline" aria-label="Pipeline" className="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-6">
        {p.stages.map((s, k) => (
          <li key={s.id} style={reveal(a, k * 150)} className="flex min-w-0 flex-col rounded-xl border border-paper-line bg-white px-2 py-1.5 shadow-card">
            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-ink-soft"><span className="grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] text-white">{k + 1}</span>{s.name}</p>
            <p className="font-serif text-xl font-semibold tabular-nums leading-tight text-ink">{Math.round(s.out * progress(a, 200 + k * 150, 700))}<span className="ml-1 font-sans text-[10px] font-medium text-ink-soft">{s.id === "link" ? "links" : s.id === "extract" || s.id === "resolve" || s.id === "approve" ? "rules" : "records"}</span></p>
            <p className="line-clamp-2 text-[10.5px] leading-snug text-ink" title={s.example}>{s.example}</p>
          </li>
        ))}
      </ol>
      <div role="tablist" aria-label="Knowledge views" className="flex shrink-0 gap-1 overflow-x-auto rounded-xl border border-paper-line bg-white p-1">
        {tabs.map(([v, label]) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => { onPause(); setPick(v); }} className={cx("min-h-[30px] shrink-0 rounded-lg px-3 text-xs font-semibold", view === v ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>{label}</button>)}
      </div>
      <section aria-label="Focus" className={cx("rounded-2xl border border-brand/40 bg-white p-2.5 shadow-card", FILL)}>
        {view === "patterns" && (
          <ul data-cue="patterns" tabIndex={0} className="grid gap-1.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand lg:grid-cols-2" aria-label="Suggested patterns">
            {cards.map((x, k) => {
              const st = decision(x, k);
              return (
                <li key={x.key} data-cue={k === 0 ? "approve-cards" : undefined} style={reveal(b === -Infinity ? Infinity : b, k * 100)} className={cx("min-w-0 rounded-xl border px-2 py-1 text-[11px]", st === "Approved" ? "border-ok/40 bg-ok-soft/40" : st === "Pending" ? "border-paper-line bg-white" : "border-paper-line bg-paper")}>
                  <p className="flex items-center gap-1"><Chip tone={TYPE_TONE[x.type]}>{x.type}</Chip><b className="min-w-0 flex-1 truncate text-xs text-ink" title={ruleFor(x, m.today)?.text}>{x.title}</b>
                    {st === "Pending" && x.status !== "Retired" ? (
                      <span className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => set(x.key, "Approved")} className="min-h-[24px] rounded-md bg-brand px-2 text-[10px] font-semibold text-white">Approve</button>
                        <button type="button" onClick={() => set(x.key, "Approved")} className="min-h-[24px] rounded-md border border-paper-line px-2 text-[10px] font-semibold text-ink">Edit</button>
                        <button type="button" onClick={() => set(x.key, "Rejected")} className="min-h-[24px] rounded-md border border-paper-line px-2 text-[10px] font-semibold text-ink">Reject</button>
                      </span>
                    ) : <span className={cx("shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold", st === "Approved" ? "bg-tint-teal-ink text-white" : st === "Pending" ? "bg-paper-peri text-ink" : "bg-ink text-white")}>{st === "Approved" ? "Live" : st}</span>}
                  </p>
                  <p className="mt-0.5 truncate text-ink-soft">{x.decision && st !== "Approved" && st !== "Pending" ? x.decision : `Evidence ${x.evidence.length}: ${x.evidence.slice(0, 5).map((e) => e.id).join(", ")}${x.evidence.length > 5 ? "…" : ""}`}</p>
                </li>
              );
            })}
          </ul>
        )}
        {view === "conflict" && (
          <div data-cue="conflict" className="grid gap-2 text-xs lg:grid-cols-[1fr_1fr]">
            <div className="grid gap-1.5 sm:grid-cols-2 lg:col-span-2">
              <p className="rounded-xl border border-paper-line bg-paper px-3 py-2 text-ink"><b>Hospital policy 4</b><br />Add -25 whenever a chronic condition is also managed at a procedure visit.</p>
              <p className="rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-ink"><b>Summit policy 4.2</b><br />Pay -25 only when the note shows a separate, significant problem.</p>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">Priority order</p>
              <ol className="mt-1 flex flex-wrap items-center gap-1">{PRIORITY.map((x, k) => <li key={x} className="flex items-center gap-1">{k > 0 && <span aria-hidden className="text-ink-soft">›</span>}<Chip tone={k === 0 ? "rose" : k === 2 ? "cyan" : "ink"}>{k + 1}. {x}</Chip></li>)}</ol>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => set("conflict", "Approved")} disabled={confirmed} className={cx("min-h-[32px] rounded-lg px-3 text-xs font-semibold", confirmed ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{confirmed ? "✓ Confirmed by the coding lead" : "Confirm: payer contract wins"}</button>
              {confirmed && <span className="text-ink">Hospital policy 4 is retired; the lead will update it.</span>}
            </div>
          </div>
        )}
        {view === "cards" && (
          <div data-cue="cards">
            <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3" aria-label="Knowledge cards">
              {live.map((x) => {
                const v = ruleFor(x, m.today)!;
                return (
                  <li key={x.key} className="min-w-0 rounded-xl border border-paper-line bg-white px-2 py-1 text-[10.5px] text-ink">
                    <p className="flex items-center gap-1"><b className="min-w-0 flex-1 truncate text-xs">{x.title}</b><Chip tone="teal">● Live</Chip></p>
                    <p className="truncate text-ink-soft">{x.type} · {[x.scope.payer, x.scope.clinician].filter(Boolean).join(" · ") || x.scope.specialty} · evidence {x.evidence.length}</p>
                    <p className="truncate text-ink-soft">{v.v} from {day(v.effective)} · owner {x.owner}</p>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2"><StatusStrip status={{ EHR: "Live", "Coder log": "Live", Billing: "Live", "Payer policy": "Live", Standards: "Live" }} /></div>
          </div>
        )}
      </section>
    </div>
  );
}
