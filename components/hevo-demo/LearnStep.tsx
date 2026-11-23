"use client";
/** Step 7: a correction becomes a rule, a decision is remembered with its outcome, a playbook, one ARR, and each role's channel. */
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { FILL, Head, HevoAdds, Panel, SCREEN } from "./Parts";

function Bar({ label, v, max, tone }: { label: string; v: number; max: number; tone: string }) {
  return (
    <li className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-1.5">
      <span className="text-ink">{label}</span>
      <span aria-hidden className="block h-2.5 overflow-hidden rounded-full bg-paper-line"><span className={cx("block h-full rounded-full", tone)} style={{ width: `${Math.max(3, (v / max) * 100)}%` }} /></span>
      <b className="tabular-nums text-ink">{v}</b>
    </li>
  );
}

export function LearnStep({ scene, m }: { scene: HSceneId; m: Model }) {
  const at = useSceneTime(STEP_SCENES[7], scene);
  const a = at("l-correct"), b = at("l-decision"), c = at("l-more");
  const L = m.learning, o = L.decision.outcome, max = Math.max(o.baseline, o.during, o.after);
  return (
    <div className={SCREEN}>
      <Head n={7} sub="Corrections, decisions and outcomes are remembered, so next week's answers are better than this week's." />
      <div className={cx("grid content-start gap-2 lg:grid-cols-3", FILL)}>
        <Panel title="Corrections become rules" x={a} cue="l-correct">
          <p className="text-[11px] text-ink"><b>{L.correction.byName}</b>: “{L.correction.note}”</p>
          <p className="mt-1 rounded-lg bg-brand-soft px-2 py-1 text-[11px] text-ink"><b>New rule:</b> {L.correction.rule}</p>
          <p className="mt-1 text-[11px] text-ink">Competitor tags this week: <b>{L.correction.before.length}</b> before, <b>{L.correction.after.length}</b> after re-running extraction.</p>
        </Panel>
        <Panel title="Decision memory, with the outcome" x={b} cue="l-decision">
          <p className="text-[11px] text-ink"><b>{L.decision.what}</b>, {L.decision.when}, by {L.decision.by}.</p>
          <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-soft">India card declines per 100 charges</p>
          <ul className="mt-0.5 space-y-0.5 text-[11px]" style={reveal(b, 600)}>
            <Bar label="Before" v={o.baseline} max={max} tone="bg-ok" /><Bar label="Flag on" v={o.during} max={max} tone="bg-bad" /><Bar label="Rolled back" v={o.after} max={max} tone="bg-ok" />
          </ul>
          <p className="mt-1 text-[11px] text-ink" style={reveal(b, 1400)}>{o.normal ? "Back to normal by Tuesday." : "Not back to normal yet."} {L.decision.followUp}</p>
        </Panel>
        <Panel title="A playbook, learned" x={c} cue="l-more">
          <p className="text-[11px] text-ink"><b>When:</b> {L.playbook.trigger}</p>
          <p className="mt-0.5 text-[11px] text-ink"><b>Suggest first:</b> {L.playbook.first}</p>
          <p className="mt-0.5 text-[11px] text-ink-soft">Seen {L.playbook.seen} time. Approved by {L.playbook.approvedBy}.</p>
        </Panel>
        <Panel title="One ARR" x={c}>
          <p className="text-[11px] text-ink">Defined once: “{L.glossary.agreed}”</p>
          <p className="mt-0.5 text-[11px] text-ink-soft">{L.glossary.salesField}. This closes the gap Step 1 found.</p>
        </Panel>
        <Panel title="Each role, its channel" x={c}>
          <ul className="space-y-0.5 text-[11px]">{L.prefs.map((p) => <li key={p.person} className="flex justify-between gap-2"><span className="text-ink"><b>{p.role}</b> · {p.person}</span><span className="text-ink-soft">{p.how}, {p.when}</span></li>)}</ul>
        </Panel>
        <Panel title="Across many pipelines" x={c}>
          <p className="text-[11px] text-ink">{L.pattern}</p>
          <p className="mt-0.5 text-[11px] text-ink-soft">Learned from patterns across many pipelines, anonymized. No single customer could learn this alone.</p>
        </Panel>
      </div>
      <HevoAdds n={7} x={c} />
    </div>
  );
}
