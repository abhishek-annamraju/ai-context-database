"use client";
/** Step 3: de-identified rows become knowledge cards: clean, classify, extract, link evidence, resolve conflicts, human approval. */
import { useState } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Model } from "@/lib/demos/arintra/model";
import { PRIORITY, type Card } from "@/lib/demos/arintra/pipeline";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { day } from "@/lib/demos/arintra/types";
import { ruleFor } from "@/lib/demos/arintra/versions";
import { Chip, Head, Panel, StatusStrip } from "./Parts";

type Decision = "Approved" | "Rejected" | "Retired" | "Pending";
const TYPE_TONE: Record<Card["type"], "rose" | "violet" | "cyan" | "amber" | "teal" | "indigo"> = { "Payer rule": "rose", "Standard rule": "indigo", "Hospital policy": "cyan", "Coder pattern": "amber", "Denial pattern": "violet", "Doctor pattern": "teal" };

export function KnowledgeStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[3], scene);
  const a = at("k-pipeline"), b = at("k-patterns"), c = at("k-conflict"), d = at("k-approve"), e = at("k-cards");
  const p = m.pipeline;
  const cards = m.cards.filter((x) => !["appeal-25", "meera-hf-answers"].includes(x.key));
  const [mine, setMine] = useState<Record<string, Decision>>({});
  const confirmed = mine["conflict"] === "Approved" || c >= ACT + 600;
  const decision = (x: Card, k: number): Decision => {
    if (mine[x.key]) return mine[x.key];
    if (x.status === "Retired") return confirmed ? "Retired" : "Pending";
    if (d < ACT + k * 220) return "Pending";
    return x.status === "Rejected" ? "Rejected" : "Approved";
  };
  const live = cards.filter((x, k) => decision(x, k) === "Approved");
  const set = (key: string, v: Decision) => { onPause(); setMine((s) => ({ ...s, [key]: v })); };
  return (
    <div className="flex flex-col gap-3">
      <Head n={3} sub="AI suggests every rule and pattern; a human approves. Only approved rules go live." />
      <ol data-cue="pipeline" aria-label="Pipeline" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {p.stages.map((s, k) => (
          <li key={s.id} style={reveal(a, k * 150)} className="flex min-w-0 flex-col rounded-2xl border border-paper-line bg-white p-2.5 shadow-card">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-soft"><span className="grid h-5 w-5 place-items-center rounded-full bg-brand text-[10px] text-white">{k + 1}</span>{s.name}</p>
            <p className="mt-1 font-serif text-2xl font-semibold tabular-nums text-ink">{Math.round(s.out * progress(a, 200 + k * 150, 700))}<span className="ml-1 font-sans text-[11px] font-medium text-ink-soft">{s.id === "link" ? "links" : s.id === "extract" || s.id === "resolve" || s.id === "approve" ? "rules" : "records"}</span></p>
            <p className="mt-0.5 line-clamp-4 text-[11px] leading-snug text-ink">{s.example}</p>
          </li>
        ))}
      </ol>
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={`Suggested patterns (${cards.length}), each with its evidence`} x={b} cue="patterns">
          <ul tabIndex={0} className="space-y-1.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand" aria-label="Suggested patterns">
            {cards.map((x, k) => {
              const st = decision(x, k);
              return (
                <li key={x.key} data-cue={k === 0 ? "approve-cards" : undefined} style={reveal(b === -Infinity ? Infinity : b, k * 120)} className={cx("rounded-xl border px-2.5 py-1.5 text-xs", st === "Approved" ? "border-ok/40 bg-ok-soft/40" : st === "Rejected" || st === "Retired" ? "border-paper-line bg-paper" : "border-paper-line bg-white")}>
                  <p className="flex flex-wrap items-center gap-1.5"><Chip tone={TYPE_TONE[x.type]}>{x.type}</Chip><b className="min-w-0 flex-1 text-ink">{x.title}</b>
                    <span className={cx("rounded-full px-1.5 py-px text-[10px] font-bold", st === "Approved" ? "bg-tint-teal-ink text-white" : st === "Pending" ? "bg-paper-peri text-ink" : "bg-ink text-white")}>{st === "Approved" ? "Live" : st}</span></p>
                  <p className="mt-0.5 text-ink">{ruleFor(x, m.today)?.text}</p>
                  <p className="mt-0.5 text-ink-soft">Evidence ({x.evidence.length}): {x.evidence.slice(0, 6).map((e) => e.id).join(", ")}{x.evidence.length > 6 ? ` and ${x.evidence.length - 6} more` : ""}</p>
                  {x.decision && st !== "Pending" && st !== "Approved" && <p className="mt-0.5 font-semibold text-ink">{x.decision}</p>}
                  {st === "Pending" && x.status !== "Retired" && (
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => set(x.key, "Approved")} className="min-h-[28px] rounded-lg bg-brand px-2.5 text-[11px] font-semibold text-white">Approve</button>
                      <button type="button" onClick={() => set(x.key, "Approved")} className="min-h-[28px] rounded-lg border border-paper-line bg-white px-2.5 text-[11px] font-semibold text-ink">Edit</button>
                      <button type="button" onClick={() => set(x.key, "Rejected")} className="min-h-[28px] rounded-lg border border-paper-line bg-white px-2.5 text-[11px] font-semibold text-ink">Reject</button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
        <div className="flex min-w-0 flex-col gap-3">
          <Panel title="Resolve a conflict" x={c} cue="conflict">
            <div className="grid gap-1.5 text-xs sm:grid-cols-2">
              <p className="rounded-lg border border-paper-line bg-paper px-2 py-1.5 text-ink"><b>Hospital policy 4</b><br />Add -25 whenever a chronic condition is also managed at a procedure visit.</p>
              <p className="rounded-lg border border-brand/30 bg-brand-soft px-2 py-1.5 text-ink"><b>Summit policy 4.2</b><br />Pay -25 only when the note shows a separate, significant problem.</p>
            </div>
            <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Priority order</p>
            <ol className="mt-0.5 flex flex-wrap items-center gap-1 text-xs">{PRIORITY.map((x, k) => <li key={x} className="flex items-center gap-1">{k > 0 && <span aria-hidden className="text-ink-soft">›</span>}<Chip tone={k === 0 ? "rose" : k === 2 ? "cyan" : "ink"}>{k + 1}. {x}</Chip></li>)}</ol>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => set("conflict", "Approved")} disabled={confirmed} className={cx("min-h-[32px] rounded-lg px-3 text-xs font-semibold", confirmed ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{confirmed ? "✓ Confirmed by the coding lead" : "Confirm: payer contract wins"}</button>
              {confirmed && <span className="text-xs text-ink">Hospital policy 4 is retired; the lead will update it.</span>}
            </div>
          </Panel>
          <Panel title={`Knowledge cards live (${live.length})`} x={e} cue="cards">
            <ul className="grid gap-1.5" aria-label="Knowledge cards">
              {live.map((x) => {
                const v = ruleFor(x, m.today)!;
                return (
                  <li key={x.key} className="rounded-xl border border-paper-line bg-white px-2.5 py-1.5 text-[11px] text-ink">
                    <p className="flex flex-wrap items-center gap-1"><b className="text-xs">{x.title}</b><Chip tone={TYPE_TONE[x.type]}>{x.type}</Chip><Chip tone="teal">● Live</Chip></p>
                    <p className="text-ink-soft">Scope: {[x.scope.payer, x.scope.clinician, x.scope.specialty].filter(Boolean).join(" · ")} · Evidence {x.evidence.length} · {v.v} from {day(v.effective)} · Owner: {x.owner}</p>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2" style={reveal(e, ACT)}><StatusStrip status={{ EHR: "Live", "Coder log": "Live", Billing: "Live", "Payer policy": "Live", Standards: "Live" }} /></div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
