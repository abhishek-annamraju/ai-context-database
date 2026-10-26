"use client";
/**
 * The /revenue-gtm-demo screens for every step but Step 6 (see Workbench). Each is a small, live
 * version of the app's page for that step, on Keyline Identity's forecast week, driven by the
 * clock: what is selected, opened or counted depends on how far into the step's scenes we are.
 */
import { useMemo, type ReactNode } from "react";
import { GlowGraph } from "@/components/GlowGraph";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Book } from "@/lib/demos/revenue/book";
import { SOURCES } from "@/lib/demos/revenue/data";
import { ARR_LABEL } from "@/lib/demos/revenue/glossary";
import { cite, type RevenueKB } from "@/lib/demos/revenue/kb";
import type { Metrics } from "@/lib/demos/revenue/metrics";
import { answer, makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import { ABSTAIN_CASES } from "@/lib/demos/revenue/questions";
import { VIEWERS, viewFor, type Role } from "@/lib/demos/revenue/roles";
import { day } from "@/lib/demos/revenue/rules";
import { HINT, HINT_MS, R_STEPS, STEP_SCENES, learnedRule, type DemoFacts, type RSceneId } from "@/lib/demos/revenue/script";
import { SKILLS, runSkill } from "@/lib/demos/revenue/skills";
import { catalog, knowledgeGraph, sourceRows } from "@/lib/demos/revenue/steps";
import { SURFACES } from "@/lib/demos/revenue/surfaces";
import { TRAPS } from "@/lib/demos/revenue/traps";
import { AbstainCard } from "./AbstainCard";
import { MetricsPanel } from "./MetricsPanel";
import { PersonaPicker } from "./PersonaPicker";
import { SnapshotDiff } from "./SnapshotDiff";
import { TrapList } from "./TrapList";
import { Chip, Lines, Trust } from "./parts";

const state = (x: number) => (x === -Infinity ? "next" : x === Infinity ? "done" : "now");

/** A screen's heading: the step, its name, one line about it, and "Why this step?". */
export function Head({ n, sub, onWhy, children }: { n: number; sub: string; onWhy: () => void; children?: ReactNode }) {
  const s = R_STEPS[n - 1];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-lg lg:h-11 lg:w-11 lg:text-2xl">{s.emoji}</span>
      <div className="min-w-[13rem] flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-[10px] font-bold uppercase tracking-widest text-glow">
          Step {n} of {R_STEPS.length}
          <button type="button" onClick={onWhy} className="inline-flex min-h-[28px] items-center gap-1 rounded-md text-[11px] font-semibold normal-case tracking-normal text-brand-deep hover:underline"><span aria-hidden>ⓘ</span> Why this step?</button>
        </p>
        <h2 className="font-serif text-lg font-semibold leading-tight text-ink lg:text-2xl">{s.title}</h2>
        <p className="text-xs text-ink-soft lg:text-sm">{sub}</p>
      </div>
      {children}
    </div>
  );
}

export function Panel({ title, x, children, cue, className }: { title: string; x: number; children: ReactNode; cue?: string; className?: string }) {
  const st = state(x);
  return (
    // Coming up: a dashed outline, not faded text, so everything on screen stays readable.
    <section data-cue={cue} className={cx("min-w-0 rounded-2xl border p-3 transition-colors duration-500 lg:p-4", st === "now" ? "border-brand/50 bg-white shadow-lift" : st === "next" ? "border-dashed border-paper-edge bg-paper" : "border-paper-line bg-white", className)}>
      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft lg:text-sm">{title}{st === "done" && <span className="text-tint-teal-ink">✓</span>}</h3>
      {children}
    </section>
  );
}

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

// ------------------------------------------------------------------ Step 2: Context database
export function ModelScreen({ scene, kb, onWhy }: { scene: RSceneId; kb: RevenueKB; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[2], scene);
  const a = at("m-cards"), b = at("m-rule");
  const c = useMemo(() => catalog(kb), [kb]);
  const card = "min-w-0 rounded-2xl border border-paper-line bg-white p-3";
  const h = "mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft";
  return (
    <div className="flex flex-col gap-3">
      <Head n={2} sub="Everything the assistant knows has a place." onWhy={onWhy} />
      <div data-cue="catalog" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <section className={card} style={reveal(a, 0)}>
          <h3 className={h}>Concepts ({c.concepts.length})</h3>
          <ul className="space-y-1">{c.concepts.map((x) => <li key={x.name} className="flex items-center justify-between gap-2 text-sm text-ink">{x.name}<span className={cx("rounded-full px-2 py-0.5 text-[11px] font-semibold", x.status === "approved" ? "bg-ok-soft text-tint-teal-ink" : "bg-warn-soft text-warn")}>{x.status === "approved" ? "Approved" : "In conflict"}</span></li>)}</ul>
        </section>
        <section className={card} style={reveal(a, ACT + 150)}>
          <h3 className={h}>Entities</h3>
          <ul className="grid grid-cols-2 gap-1.5">{c.entities.map((e) => <li key={e.name} className="rounded-lg bg-paper px-2 py-1"><span className="font-serif text-xl font-semibold text-ink">{e.count}</span> <span className="text-xs font-semibold text-ink">{e.name}s</span></li>)}</ul>
        </section>
        <section className={cx(card, "sm:row-span-2")} style={reveal(a, ACT + 300)}>
          <h3 className={h}>Rules ({c.rules.length})</h3>
          <ul className="space-y-1">{c.rules.map((r) => {
            const hot = r.id === "PB-02" && b >= ACT;
            return <li key={r.id} data-cue={`rule-${r.id}`} className={cx("rounded-lg px-2 py-1 text-xs", hot ? "bg-brand-soft text-ink ring-1 ring-brand/40" : "text-ink")}><b>{r.id}</b> {r.title}{hot && <span className="mt-0.5 block text-ink">{r.text}</span>}</li>;
          })}</ul>
        </section>
        <section className={card} style={reveal(a, ACT + 450)}>
          <h3 className={h}>Metrics</h3>
          <ul className="space-y-1">{c.metrics.map((m) => <li key={m.name} className="text-xs text-ink"><b>{m.name}:</b> {m.basis}</li>)}</ul>
        </section>
        <section className={card} style={reveal(a, ACT + 600)}>
          <h3 className={h}>Versions ({c.versions.length})</h3>
          <ul className="space-y-0.5">{c.versions.slice(0, 5).map((v, k) => <li key={k} className="flex justify-between gap-2 text-xs text-ink"><span className="truncate">{v.what}</span><span className="shrink-0 text-ink-soft">{v.version}</span></li>)}</ul>
        </section>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 3: Sources
export function SourcesScreen({ scene, kb, facts, onWhy }: { scene: RSceneId; kb: RevenueKB; facts: DemoFacts; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[3], scene);
  const a = at("s-grid"), b = at("s-pii"), c = at("s-age");
  const rows = useMemo(() => sourceRows(kb, SOURCES), [kb]);
  const pii = Math.round(facts.pii * progress(b, ACT, 1200));
  return (
    <div className="flex flex-col gap-3">
      <Head n={3} sub={`${rows.length} sources, ${facts.passages} passages, each with an owner and a date.`} onWhy={onWhy}>
        <button type="button" data-cue="pii" className={cx("rounded-full px-3 py-1 text-xs font-semibold transition-colors", b >= ACT ? "bg-tint-violet-soft text-tint-violet-ink" : "bg-paper-peri text-ink")}>PII removed: {b >= ACT ? pii : "…"}</button>
      </Head>
      <ul data-cue="sources" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Sources">
        {rows.map((s, k) => {
          const flag = s.id === "playbook_rules" && c >= ACT;
          const tone = s.days <= 7 ? "bg-ok-soft text-tint-teal-ink" : s.days <= 30 ? "bg-brand-soft text-brand-deep" : "bg-warn-soft text-warn";
          return (
            <li key={s.id} data-cue={`src-${s.id}`} style={reveal(a, k * 90)} className={cx("min-w-0 rounded-xl border bg-white px-2.5 py-2", flag ? "border-warn ring-2 ring-warn/30" : "border-paper-line")}>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink"><span aria-hidden>{s.icon}</span><span className="truncate">{s.title}</span></p>
              <p className="truncate text-[11px] text-ink-soft">Owner: {s.owner}</p>
              <p className="mt-1 flex flex-wrap gap-1 text-[11px] font-semibold">
                <span className={cx("rounded-full px-1.5 py-0.5", tone)}>{s.days === 0 ? "today" : `${s.days}d old`}</span>
                <span className="rounded-full bg-paper-peri px-1.5 py-0.5 text-ink">{s.passages} passages</span>
                {s.scrubbed && b >= ACT && <span className="rounded-full bg-tint-violet-soft px-1.5 py-0.5 text-tint-violet-ink">PII −{Math.round(s.pii * progress(b, ACT, 1200))}</span>}
                {flag && <span className="rounded-full bg-warn px-1.5 py-0.5 text-white">Stale: flagged</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ------------------------------------------------------------------ Step 4: Tag & extract
const KEY_FACTS: { passage: string; label: string; tags: string[]; cue?: string }[] = [
  { passage: "call_transcripts:CALL-01@00:04:45", label: "Orbitline: when procurement can sign", tags: ["close date"], cue: "fact-close" },
  { passage: "crm_opportunities:OPP-102", label: "Alder & Pike: economic buyer", tags: ["commit"] },
  { passage: "contracts:CTR-TESSARO-2025", label: "Tessaro: contract ramp", tags: ["ramp", "currency"] },
  { passage: "email_threads:EM-08-1", label: "Halcyon Online: partner registration", tags: ["duplicate"] },
];

export function ExtractScreen({ scene, kb, book, onWhy }: { scene: RSceneId; kb: RevenueKB; book: Book; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[4], scene);
  const a = at("x-run"), b = at("x-fact"), c = at("x-graph");
  const total = kb.passages.length;
  const read = a === Infinity ? total : Math.max(0, Math.min(total, Math.floor((a - ACT) / 9)));
  const done = read >= total;
  const trust = (g: string) => kb.passages.filter((p) => p.trust === g).length;
  const graph = useMemo(() => knowledgeGraph(kb, book, c >= ACT ? book.deals.filter((d) => d.dupOf).flatMap((d) => [d.opp.id, d.dupOf!]) : []), [kb, book, c]);
  return (
    <div className="flex flex-col gap-3">
      <Head n={4} sub="Facts tagged and tied to the exact words they came from, with a trust grade." onWhy={onWhy}>
        <button type="button" data-cue="extract" className={cx("inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold", done ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>
          {done ? `✓ ${total} passages read` : a >= ACT ? `Reading… ${read}/${total}` : "✨ Extract"}
        </button>
      </Head>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" style={reveal(done ? Infinity : -Infinity, 0)}>
        {[["Passages", total], ["Trust A: system of record", trust("A")], ["Trust B: CRM, calls, email", trust("B")], ["Trust C: chat, unapproved", trust("C")]].map(([l, v]) => (
          <li key={l} className="rounded-xl border border-paper-line bg-white px-2.5 py-1.5"><span className="block text-[10px] uppercase tracking-wide text-ink-faint">{l}</span><span className="font-serif text-xl font-semibold text-ink">{v}</span></li>
        ))}
      </ul>
      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Facts, each tied to its passage" x={b}>
          <ul className="space-y-1.5">
            {KEY_FACTS.map((f, k) => {
              const p = kb.byId.get(f.passage)!, q = cite(kb, p.id, f.passage.startsWith("crm") ? "Economic buyer: blank." : undefined);
              return (
                <li key={f.passage} data-cue={f.cue} style={reveal(b, k === 0 ? 0 : 300 + k * 250)} className="rounded-lg border border-paper-line bg-white px-2.5 py-1.5 text-xs">
                  <p className="flex flex-wrap items-center gap-1"><b className="text-ink">{f.label}</b><Trust grade={p.trust} />{f.tags.map((t) => <Chip key={t} tone="cyan">{t}</Chip>)}</p>
                  <q className="mt-0.5 block break-words text-ink">{q.quote}</q>
                  <span className="text-ink-soft">{p.source.replace(/_/g, " ")} · <code className="break-all">{p.ref}</code> · {day(p.date)}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Revenue knowledge graph" x={c} cue="graph">
          <div className="overflow-hidden rounded-xl bg-paper"><GlowGraph nodes={graph.nodes} edges={graph.edges} height={300} labels={c >= ACT ? "lit" : "all"} /></div>
          <p className="mt-1 text-[11px] text-ink-soft" style={reveal(c, ACT + 300)}>Glowing: Halcyon, entered three times. Dashed lines join duplicates.</p>
        </Panel>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Step 5: Health & readiness
export function HealthScreen({ scene, kb, book, facts, onWhy }: { scene: RSceneId; kb: RevenueKB; book: Book; facts: DemoFacts; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[5], scene);
  const a = at("h-found"), b = at("h-resolve"), c = at("h-evidence"), d = at("h-week");
  const r = facts.readiness, score = b < ACT ? r.start : Math.round(r.start + (r.resolved - r.start) * progress(b, ACT + 300, 1500));
  return (
    <div className="flex flex-col gap-3">
      <Head n={5} sub="The detectors check every source against the others and the playbook." onWhy={onWhy}>
        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-paper-line bg-white px-3 py-1 text-center" role="status"><span className="block font-serif text-2xl font-semibold text-ink">{score}</span><span className="text-[10px] uppercase tracking-wide text-ink-soft">readiness</span></div>
          <button type="button" data-cue="resolve-all" className={cx("min-h-[38px] rounded-xl px-3 text-sm font-semibold", b >= ACT ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{b >= ACT ? "✓ Resolved with AI" : "Resolve all with AI"}</button>
        </div>
      </Head>
      <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <TrapList kb={kb} book={book} cue="traps" shown={(k) => reveal(a, k * 160)} resolvedAt={(k) => b >= ACT + 300 + k * 140} openEvidence={c >= ACT ? "T1" : null} />
        <div data-cue="week" style={reveal(d, 0)}>
          <SnapshotDiff kb={kb} book={book} compact />
        </div>
      </div>
      <p className="text-xs text-ink-soft">{TRAPS.length} traps planted, {facts.traps} found. The fix shown is the playbook&apos;s: “Resolve with AI” applies it offline, or choose your own in the app.</p>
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
