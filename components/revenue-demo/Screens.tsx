"use client";
/**
 * The /revenue-gtm-demo screens for Steps 1, 7 and 8 (Steps 2 to 5 have a file each, Step 6 is
 * the Workbench). Each is a small, live version of the app's page for that step, on Keyline
 * Identity's forecast week, driven by the clock: what is selected, opened or counted depends on
 * how far into the step's scenes we are.
 */
import { useMemo } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import { ARR_LABEL } from "@/lib/demos/revenue/glossary";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import type { Metrics } from "@/lib/demos/revenue/metrics";
import { answer, makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { ABSTAIN_CASES } from "@/lib/demos/revenue/questions";
import { VIEWERS, viewFor, type Role } from "@/lib/demos/revenue/roles";
import { day } from "@/lib/demos/revenue/rules";
import { HINT, HINT_MS, STEP_SCENES, learnedRule, type DemoFacts, type RSceneId } from "@/lib/demos/revenue/script";
import { SKILLS, runSkill } from "@/lib/demos/revenue/skills";
import { SURFACES } from "@/lib/demos/revenue/surfaces";
import { AbstainCard } from "./AbstainCard";
import { Head, Panel } from "./AppParts";
import { MetricsPanel } from "./MetricsPanel";
import { PersonaPicker } from "./PersonaPicker";
import { Chip, Lines } from "./parts";

// ------------------------------------------------------------------ Step 1: Discover
const INDUSTRIES = [["💼", "B2B SaaS sales"], ["🏦", "Retail banking"], ["🏭", "Manufacturing"], ["🏥", "Healthcare"]];

export function DiscoverScreen({ scene, kb, persona, onPersona, onWhy }: { scene: RSceneId; kb: RevenueKB; persona: Role; onPersona: (r: Role) => void; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[1], scene);
  const a = at("d-industry"), b = at("d-persona"), c = at("d-meaning");
  const arr = kb.data.glossary.find((g) => g.key === "arr")!;
  const approved = kb.data.glossary.filter((g) => g.status === "approved").map((g) => g.term);
  return (
    <div className="flex flex-col gap-3">
      <Head n={1} sub="Start with the business: who is asking, and what the words mean." onWhy={onWhy} />
      <div className="grid gap-3 md:grid-cols-3">
        <Panel title="1 · Your business" x={a}>
          <ul className="space-y-1.5">
            {INDUSTRIES.map(([icon, name], k) => {
              const on = k === 0 && a >= ACT;
              return <li key={name} data-cue={k === 0 ? "industry" : undefined} className={cx("flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-sm", on ? "border-brand bg-brand-soft font-semibold text-ink" : "border-paper-line text-ink-soft")}><span aria-hidden>{icon}</span>{name}{on && <span aria-hidden className="ml-auto text-brand">✓</span>}</li>;
            })}
          </ul>
          <p className="mt-2 flex flex-wrap gap-1" style={reveal(a, ACT + 350)}>
            <Chip tone="cyan">Keyline Identity (fictional)</Chip><Chip tone="teal">Q3 forecast week, {day(kb.data.asOf)}</Chip>
          </p>
        </Panel>
        <Panel title="2 · Who is asking" x={b}>
          <PersonaPicker value={b >= ACT ? persona : null} onChange={onPersona} />
        </Panel>
        <Panel title="3 · What ARR means" x={c}>
          <ul className="space-y-1.5">
            {arr.definitions.map((d) => {
              const on = c >= ACT && d.id === "arr-finance";
              return (
                <li key={d.id} data-cue={`meaning-${d.id}`} className={cx("rounded-xl border px-2.5 py-1.5 text-xs", on ? "border-brand bg-brand-soft text-ink" : "border-paper-line text-ink")}>
                  <span className="block">{d.text}</span><span className={on ? "text-ink" : "text-ink-soft"}>{d.team} · {d.owner} · {d.status}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 rounded-lg bg-warn-soft px-2.5 py-1.5 text-xs text-warn" style={reveal(c, ACT + 400)}>Two meanings in use. Answers show both until {arr.definitions[0].owner} approves one.</p>
          <p className="mt-1.5 text-xs text-ink-soft" style={reveal(c, ACT + 700)}>Already approved: {approved.join(", ")}.</p>
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 7: Learning & memory
export function LearnScreen({ scene, kb, facts, onWhy }: { scene: RSceneId; kb: RevenueKB; facts: DemoFacts; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[7], scene);
  const a = at("l-down"), b = at("l-approve"), c = at("l-accuracy");
  const rule = useMemo(() => learnedRule(kb), [kb]);
  const before = useMemo(() => answer(makeCtx(kb), "ab-4", "grounded"), [kb]);
  const after = useMemo(() => answer(makeCtx(kb, [rule]), "ab-4", "grounded"), [kb, rule]);
  const down = a >= ACT, approved = b >= ACT;
  const typed = a === Infinity ? HINT.length : Math.max(0, Math.min(HINT.length, Math.floor((a - ACT - 400) / HINT_MS)));
  const proposed = typed >= HINT.length;
  const m = facts.metrics.after.stages;
  const bars = [
    { label: "CRM fields only", v: m.schema.accuracy, tone: "bg-bad" },
    { label: "With context", v: m.context.accuracy, tone: "bg-brand" },
    { label: "After learning", v: approved ? m.learning!.accuracy * progress(c === -Infinity ? Infinity : c, ACT, 1200) : 0, tone: "bg-ok" },
  ];
  return (
    <div className="flex flex-col gap-3">
      <Head n={7} sub="A thumbs-down and a hint become a rule once its owner approves it." onWhy={onWhy} />
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="“What is new ARR this quarter?”" x={approved ? Infinity : a}>
          <Lines lines={(approved ? after : before).lines.slice(0, 3)} compact label="The answer" />
          <div className="mt-2 flex items-center gap-2 text-sm">
            <span className="text-ink">Helpful?</span>
            <span className="rounded-lg border border-paper-line px-2 py-1">👍</span>
            <span data-cue="thumbs-down" className={cx("rounded-lg border px-2 py-1", down ? "border-bad bg-bad-soft" : "border-paper-line")}>👎</span>
          </div>
          <div className="mt-2 flex min-h-[38px] items-center rounded-xl border border-paper-line bg-paper px-3 text-sm text-ink" style={reveal(a, ACT + 300)}>
            <span className="text-ink-soft">Hint:&nbsp;</span>{HINT.slice(0, typed)}{a !== Infinity && !proposed && <span aria-hidden className="ml-px inline-block h-4 w-0.5 animate-pulse bg-ink" />}
          </div>
          <div className="mt-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-2 text-xs text-ink" style={reveal(proposed ? Infinity : -Infinity, 0)}>
            <p><b>Proposed rule:</b> ARR means the {ARR_LABEL[rule.value].toLowerCase()}.</p>
            <p>Only its owner can approve it: {rule.approvedBy}.</p>
            <button type="button" data-cue="approve" className={cx("mt-1.5 min-h-[34px] rounded-lg px-3 text-xs font-semibold", approved ? "bg-ok-soft text-tint-teal-ink" : "bg-ink text-white")}>{approved ? `✓ Approved: saved to memory as ${rule.id}` : `Approve as ${rule.approvedBy.split(" (")[0]}`}</button>
          </div>
        </Panel>
        <Panel title="Accuracy on the 24-question set" x={c} cue="accuracy">
          <ol className="space-y-2.5">
            {bars.map((x) => (
              <li key={x.label} className="text-sm">
                <div className="flex justify-between text-ink"><span className="font-semibold">{x.label}</span><span>{x.label === "After learning" && !approved ? "teach a rule first" : `${Math.round(x.v * 100)}%`}</span></div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-paper-line" aria-hidden><div className={cx("h-full rounded-full", x.tone)} style={{ width: `${x.v * 100}%` }} /></div>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-ink-soft">With context, {m.context.abstained} answers are a safe “I don&apos;t know”. The approved rule turns them into answers.</p>
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 8: Review & launch
function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const el = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(el); el.click(); el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LaunchScreen({ scene, kb, facts, persona, onWhy }: { scene: RSceneId; kb: RevenueKB; facts: DemoFacts; persona: Role; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[8], scene);
  const a = at("r-metrics"), b = at("r-launch");
  const rule = useMemo(() => learnedRule(kb), [kb]);
  const x = useMemo(() => makeCtx(kb, [rule], VIEWERS[persona]), [kb, rule, persona]);
  const gaps = useMemo(() => ABSTAIN_CASES.slice(0, 3).map((q) => ({ q, d: answer(x, q.id, "grounded"), g: answer(x, q.id, "generic") })), [x]);
  const m: Metrics = facts.metrics.after;
  const live = b >= ACT;
  const brief = () => {
    const a1 = runSkill(x, "forecast-prep", "grounded"), v = viewFor(x.kb, a1, VIEWERS[persona]);
    return [`# ${a1.title}: Keyline Identity, ${day(kb.data.asOf)}`, "", ...v.lines.map((l) => `- ${l.text}\n${l.cites.map((k) => `  - ${k.source} ${k.ref} (${day(k.date)}): "${k.quote}"`).join("\n")}`),
      "", "## I don't know", ...v.abstentions.map((g) => `- ${g.missing} Owner: ${g.owner} (${g.team}).`), "", "## Approved rules", `- ${rule.text} Approved by ${rule.approvedBy}.`].join("\n");
  };
  return (
    <div className="flex flex-col gap-3">
      <Head n={8} sub="What the assistant knows, how well it does, and where it can answer." onWhy={onWhy}>
        <button type="button" data-cue="launch-btn" className={cx("min-h-[38px] rounded-xl px-4 text-sm font-semibold", live ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{live ? `✓ Ready to launch · readiness ${facts.readiness.learned}` : "Mark ready to launch"}</button>
      </Head>
      <div data-cue="metrics"><MetricsPanel m={m} /></div>
      <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
        <section className="min-w-0 rounded-2xl border border-paper-line bg-white p-3">
          <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft">Checks, computed</h3>
          <ul className="space-y-1">{m.skills.map((s) => <li key={s.id} className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-ink">{SKILLS.find((k) => k.id === s.id)!.name}</span><span className="text-ink-soft">Generic <b className="text-bad">{s.generic}/10</b> · Grounded <b className="text-tint-teal-ink">{s.grounded}/10</b></span></li>)}</ul>
          <h3 className="mb-1 mt-3 text-xs font-bold uppercase tracking-wider text-ink-soft">Where it answers</h3>
          <p className="flex flex-wrap gap-1">{SURFACES.map((s) => <Chip key={s.id} tone="teal">✓ {s.label}</Chip>)}</p>
          <div className="mt-3 flex flex-wrap gap-2" style={reveal(b, ACT + 300)}>
            <button type="button" onClick={() => download("forecast-call-prep.md", "text/markdown", brief())} className="min-h-[36px] rounded-lg bg-brand px-3 text-xs font-semibold text-white">Download the brief</button>
            <button type="button" onClick={() => download("revenue-context.json", "application/json", JSON.stringify({ asOf: kb.data.asOf, rules: [rule], readiness: facts.readiness, accuracy: facts.accuracy }, null, 2))} className="min-h-[36px] rounded-lg border border-brand/30 bg-white px-3 text-xs font-semibold text-ink">Download rules and metrics</button>
          </div>
        </section>
        <section className="min-w-0 rounded-2xl border border-paper-line bg-white p-3" style={reveal(a, ACT + 400)}>
          <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft">Honest gaps: it says “I don&apos;t know”</h3>
          <div className="grid gap-2 sm:grid-cols-3">{gaps.map(({ q, d, g }) => <AbstainCard key={q.id} question={q.text} grounded={d} generic={g} compact />)}</div>
        </section>
      </div>
    </div>
  );
}
