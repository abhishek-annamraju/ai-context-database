"use client";
/** Step 8: the golden set as pass/fail counts per role, guardrails, a rollout plan, channels and what to measure. */
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import type { Model } from "@/lib/demos/hevo/model";
import { STEP_SCENES, type HSceneId } from "@/lib/demos/hevo/script";
import { Chip, FILL, Head, HevoAdds, Panel, SCREEN, T } from "./Parts";

const WHO: Record<string, string> = { "rep-rohan": "Sales Rep", "mgr-india": "Sales Manager", cfo: "CFO", de: "Data Engineer", agent: "Agent via MCP" };
const GUARDS = ["Role-based access: each person sees only their accounts and data", "PII hashed at ingestion: emails and card digits", "A person approves every action: no auto-rollback", "Every answer shows its evidence and its trust badge"];
const ROLLOUT: [string, string][] = [["1. Data team", "Daily pain, easy proof"], ["2. Sales and Support", "Call lists, ticket answers"], ["3. Leadership", "Weekly digests"]];
const CHANNELS = ["In-app", "Slack", "Email digest", "MCP for AI agents"];
const MEASURE = ["Tickets avoided", "Time to explain a failure", "Full re-syncs avoided", "Actions taken on alerts", "Weekly active roles"];

export function LaunchStep({ scene, m }: { scene: HSceneId; m: Model }) {
  const at = useSceneTime(STEP_SCENES[8], scene);
  const a = at("r-golden"), b = at("r-guard"), c = at("r-launch");
  const r = m.review;
  return (
    <div className={SCREEN}>
      <Head n={8} sub={<>Prove it on the questions people actually asked in Step 1, then roll it out carefully. Counts, not a single headline score.</>} />
      <div className={cx("grid gap-2 lg:grid-cols-[1.35fr_1fr]", FILL)}>
        <Panel title={<T k="golden set">Golden set by role</T>} x={a} cue="golden" className="min-h-0" right={<span className="text-xs text-ink"><b className="text-tint-teal-ink">{r.pass} pass</b> · <b className="text-tint-amber-ink">{r.fail} not covered yet</b></span>}>
          <ul className="mb-1 flex flex-wrap gap-1">{r.byAsker.map((x) => <li key={x.asker}><Chip tone={x.fail ? "amber" : "teal"}>{WHO[x.asker]}: {x.pass} of {x.pass + x.fail}</Chip></li>)}</ul>
          <ul className="space-y-px text-[11px]">
            {r.results.map((x, k) => (
              <li key={x.id} style={reveal(a, k * 90)} className="flex min-w-0 items-center gap-1.5">
                <span aria-hidden className={x.pass ? "text-tint-teal-ink" : "text-tint-amber-ink"}>{x.pass ? "✓" : "▲"}</span>
                <span className="w-24 shrink-0 truncate text-ink-soft">{WHO[x.asker.startsWith("agent:") ? "agent" : x.asker]}</span>
                <span className="min-w-0 flex-1 truncate text-ink" title={`${x.question}: ${x.answer}`}>{x.question}</span>
                <span className="hidden shrink-0 text-ink-soft xl:inline">{x.pass ? (x.allowed ? x.checks.map((c) => c.name).filter((n, i, s) => s.indexOf(n) === i).join(", ") : "Refused, as it should") : "Not covered yet: says so, no guess"}</span>
                <span className="sr-only">{x.pass ? "passes" : "not covered yet"}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <div className="grid min-h-0 content-start gap-2">
          <Panel title="Guardrails" x={b} cue="guard">
            <ul className="space-y-0.5 text-[11px] text-ink">{GUARDS.map((g) => <li key={g}>🛡️ {g}</li>)}</ul>
          </Panel>
          <Panel title="Rollout and channels" x={c} cue="launch">
            <ol className="grid grid-cols-3 gap-1 text-[11px]">{ROLLOUT.map(([h, t]) => <li key={h} className="rounded-lg bg-paper px-1.5 py-1"><b className="block text-ink">{h}</b><span className="text-ink-soft">{t}</span></li>)}</ol>
            <p className="mt-1 flex flex-wrap gap-1">{CHANNELS.map((x) => <Chip key={x} tone="indigo">{x}</Chip>)}</p>
          </Panel>
          <Panel title="What to measure" x={c}>
            <p className="flex flex-wrap gap-1">{MEASURE.map((x) => <Chip key={x}>{x}</Chip>)}</p>
          </Panel>
        </div>
      </div>
      <HevoAdds n={8} x={c} />
    </div>
  );
}
