"use client";
/** Step 7: a thumbs-down and a hint become a proposed rule; the owner approves it; accuracy is measured again. */
import { useMemo, useState } from "react";
import type { LearnedRule } from "@/lib/demos/revenue/glossary";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { HINTS, approve, proposeFromHint, type Proposal } from "@/lib/demos/revenue/learning";
import type { Metrics } from "@/lib/demos/revenue/metrics";
import { answer, makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { QUESTIONS, question } from "@/lib/demos/revenue/questions";
import { day } from "@/lib/demos/revenue/rules";
import { AccuracyBars } from "./MetricsPanel";
import { Cites, Lines, Panel, cx } from "./parts";

export function StepLearn({ kb, rules, onLearn, onForget, metrics }: { kb: RevenueKB; rules: LearnedRule[]; onLearn: (r: LearnedRule) => void; onForget: (id: string) => void; metrics: Metrics | null }) {
  const q = question("ab-4");
  const a = useMemo(() => answer(makeCtx(kb, rules), q.id, "grounded"), [kb, rules, q.id]);
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [hint, setHint] = useState("");
  const [proposal, setProposal] = useState<Proposal | null | "none">(null);
  const changed = metrics?.stages.learning ? QUESTIONS.filter((k) => metrics.stages.context.grades[k.id] !== metrics.stages.learning!.grades[k.id]) : [];
  const submit = () => setProposal(proposeFromHint(kb, hint) ?? "none");
  return (
    <div className="space-y-4">
      <Panel title={`“${q.text}”`}>
        <Lines lines={a.lines} compact label="Current answer" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ink">Was this helpful?</span>
          <button type="button" aria-pressed={vote === "up"} onClick={() => setVote("up")} className={cx("min-h-[40px] rounded-xl border px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand", vote === "up" ? "border-ok bg-ok-soft text-tint-teal-ink" : "border-paper-line bg-white")}><span aria-hidden>👍</span> Yes</button>
          <button type="button" aria-pressed={vote === "down"} onClick={() => setVote("down")} className={cx("min-h-[40px] rounded-xl border px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand", vote === "down" ? "border-bad bg-bad-soft text-bad" : "border-paper-line bg-white")}><span aria-hidden>👎</span> No</button>
        </div>
        {vote === "up" && <p className="mt-2 text-sm text-ink-soft" role="status">Thanks. Nothing changes: a thumbs-up alone is not a rule.</p>}
        {vote === "down" && (
          <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <label htmlFor="hint" className="block text-sm font-semibold text-ink">What should it know? Give a short hint.</label>
            <div className="flex flex-wrap gap-1.5">{HINTS.map((h) => <button key={h} type="button" onClick={() => setHint(h)} className="min-h-[36px] rounded-full border border-paper-line bg-paper px-3 text-xs text-ink hover:border-brand/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">{h}</button>)}</div>
            <div className="flex flex-wrap gap-2">
              <input id="hint" value={hint} onChange={(e) => setHint(e.target.value)} className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-paper-line px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" placeholder="e.g. ARR = finance definition" />
              <button type="submit" className="min-h-[44px] rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Send feedback</button>
            </div>
          </form>
        )}
        {proposal === "none" && <p className="mt-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn" role="status">I can&apos;t turn that hint into a rule. It is kept as a note for the owner instead.</p>}
        {proposal && proposal !== "none" && (
          <div className="mt-3 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2" role="status">
            <p className="text-sm font-semibold text-ink">Proposed rule: {proposal.text}</p>
            <p className="text-sm text-ink-soft">Only the owner can approve it: {proposal.owner} ({proposal.team}).</p>
            <Cites cites={proposal.cites} label="Why" />
            <button type="button" disabled={rules.some((r) => r.key === proposal.key && r.value === proposal.value)}
              onClick={() => { onLearn(approve(proposal, q.text, kb.data.asOf, rules.length + 1)); setProposal(null); setVote(null); setHint(""); }}
              className="mt-2 min-h-[44px] rounded-xl bg-ink px-4 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Approve as {proposal.owner}</button>
          </div>
        )}
      </Panel>
      <Panel title="Accuracy, measured again after every change">
        {metrics ? <AccuracyBars m={metrics} /> : <p className="text-sm text-ink-soft">Measuring…</p>}
        {changed.length > 0 && <p className="mt-2 text-sm text-ink" role="status">The rule fixed {changed.length} answer{changed.length === 1 ? "" : "s"}: {changed.map((k) => `“${k.text}”`).join(", ")}.</p>}
      </Panel>
      <Panel title="Memory: approved rules">
        {rules.length ? (
          <ul className="space-y-2">{rules.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-ok-soft px-3 py-2 text-sm">
              <span className="min-w-0 text-ink"><span className="font-semibold">{r.id}: {r.text}</span><span className="block text-xs text-ink-soft">Approved by {r.approvedBy} on {day(r.date)}, from feedback on “{r.from}”.</span></span>
              <button type="button" onClick={() => onForget(r.id)} className="min-h-[36px] rounded-md px-2 text-xs font-semibold text-ink underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Remove</button>
            </li>
          ))}</ul>
        ) : <p className="text-sm text-ink-soft">No rules yet. Give the answer above a thumbs-down and a hint.</p>}
      </Panel>
    </div>
  );
}
