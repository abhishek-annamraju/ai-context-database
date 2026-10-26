"use client";
/**
 * /revenue-gtm-demo: the Revenue Context Assistant for Keyline Identity's Q3 forecast week, in the
 * app's 8 steps. Runs entirely in the browser from typed seed data with rule-based answers; when
 * an AI key is configured, a Live AI toggle rewords grounded answers server-side (same facts, same
 * citations, metered).
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { StepWhyDialog } from "@/components/StepWhy";
import { DATA, SOURCES } from "@/lib/demos/revenue/data";
import type { LearnedRule } from "@/lib/demos/revenue/glossary";
import { buildRevenueKB } from "@/lib/demos/revenue/kb";
import { evaluate, type Metrics } from "@/lib/demos/revenue/metrics";
import { makeCtx } from "@/lib/demos/revenue/offlineCompiler";
import type { Role } from "@/lib/demos/revenue/roles";
import { day } from "@/lib/demos/revenue/rules";
import { whyExamples, type Resolution, type StepSlug } from "@/lib/demos/revenue/steps";
import type { TrapId } from "@/lib/demos/revenue/traps";
import { STEPS } from "@/lib/steps";
import { StepAnswer } from "./StepAnswer";
import { StepDiscover, StepExtract, StepModel, StepSources, type Meanings } from "./StepsEarly";
import { StepLaunch } from "./StepLaunch";
import { StepLearn } from "./StepLearn";
import { TrapList } from "./TrapList";
import { cx } from "./parts";

const KB = buildRevenueKB(DATA);

const INTRO: Record<StepSlug, string> = {
  intent: "Start with the business: who is asking, and what the words mean.",
  model: "Everything the assistant knows has a place: concepts, entities, rules, metrics and versions.",
  sources: "Eleven sources, each with an owner and a date. Text is scrubbed for personal details first.",
  context: "Facts are tagged and tied to the exact words they came from, with a trust grade.",
  messiness: "The detectors check every source against the others and the playbook. Resolve each trap.",
  ask: "Same AI, same request. One side sees CRM fields only. The other sees your revenue context.",
  learn: "A thumbs-down and a hint become a rule once its owner approves it.",
  launch: "Review what the assistant knows, how well it does, and where it can answer.",
};

export function RevenueDemo({ live }: { live: boolean }) {
  const [step, setStep] = useState(1);
  const [persona, setPersona] = useState<Role>("manager");
  const [meanings, setMeanings] = useState<Meanings>({ arr: "arr-finance", commit: "commit-playbook", bookings: "bookings-finance" });
  const [resolved, setResolved] = useState<Partial<Record<TrapId, Resolution>>>({});
  const [rules, setRules] = useState<LearnedRule[]>([]);
  const [liveOn, setLiveOn] = useState(false);
  const [why, setWhy] = useState(false);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const x = useMemo(() => makeCtx(KB, rules), [rules]);
  const examples = useMemo(() => whyExamples(KB, makeCtx(KB, []).book, SOURCES), []);
  const s = STEPS[step - 1];
  const slug = s.slug as StepSlug;

  // The metrics take a moment (48 answers and 8 scored briefs): measure after the step renders.
  const needMetrics = step >= 7;
  useEffect(() => {
    if (!needMetrics) return;
    const t = setTimeout(() => setMetrics(evaluate(KB, rules, SOURCES)), 0);
    return () => clearTimeout(t);
  }, [rules, needMetrics]);

  useEffect(() => { if (moved.current) heading.current?.focus(); moved.current = true; }, [step]);
  const go = (n: number) => { setStep(Math.max(1, Math.min(8, n))); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-paper-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <Link href="/demo" prefetch={false} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg font-serif text-lg font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.svg" alt="" width={28} height={28} className="h-7 w-7" /> Revenue Context Assistant
          </Link>
          <span className="rounded-full bg-tint-violet-soft px-2.5 py-1 text-xs font-semibold text-tint-violet-ink" title={`${KB.pii.total} emails, phone numbers, names and handles removed from ${KB.pii.texts} texts before anything reads them.`} data-testid="pii-badge">PII removed: {KB.pii.total}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {live && (
              <button type="button" role="switch" aria-checked={liveOn} onClick={() => setLiveOn((v) => !v)} className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-paper-line bg-white px-3 text-sm font-medium text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
                <span aria-hidden className={cx("relative h-5 w-9 rounded-full transition-colors", liveOn ? "bg-brand" : "bg-paper-line")}><span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left]", liveOn ? "left-[1.15rem]" : "left-0.5")} /></span>
                Live AI
              </button>
            )}
            <button type="button" onClick={() => go(6)} className="inline-flex min-h-[40px] items-center rounded-xl bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand" data-testid="skip-6">Skip to Step 6</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-5">
        <section className="rounded-3xl bg-hero px-4 py-5 sm:px-6" aria-labelledby="demo-title">
          <p className="text-xs font-semibold uppercase tracking-widest text-glow">Keyline Identity · Q3 forecast week · {day(KB.data.asOf)}</p>
          <h1 id="demo-title" className="mt-1 font-serif text-[1.7rem] font-semibold leading-tight text-ink sm:text-4xl">Same AI. Same question. One side knows your revenue context.</h1>
          <p className="mt-2 max-w-3xl text-ink-soft">A sales team&apos;s 11 sources, with 10 traps planted in them. Walk the 8 steps, or skip to the answers. Everything runs in your browser on fictional data{live ? ". Live AI is optional" : ", with no AI key needed"}.</p>
        </section>

        <nav aria-label="Steps" className="mt-4">
          <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {STEPS.map((t) => (
              <li key={t.slug} className="min-w-0">
                <button type="button" onClick={() => go(t.n)} aria-current={t.n === step ? "step" : undefined}
                  className={cx("flex min-h-[52px] w-full flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand", t.n === step ? "border-brand bg-brand text-white" : t.n < step ? "border-brand/30 bg-brand-soft text-ink" : "border-paper-line bg-white text-ink hover:border-brand/40")}>
                  <span className="text-xs font-bold">{t.n}</span>
                  <span className="text-[11px] leading-tight">{t.short}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <section aria-labelledby="step-title" className="mt-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-3">
                <span className="text-xs font-semibold uppercase tracking-widest text-glow">Step {s.n} of 8</span>
                <button type="button" onClick={() => setWhy(true)} className="inline-flex min-h-[32px] items-center gap-1 rounded-md text-xs font-semibold text-brand-deep hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"><span aria-hidden>ⓘ</span> Why this step?</button>
              </div>
              <h2 id="step-title" ref={heading} tabIndex={-1} className="font-serif text-2xl font-semibold text-ink focus:outline-none">{s.short}</h2>
              <p className="mt-1 text-ink-soft">{INTRO[slug]}</p>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">Step {s.n} of 8: {s.short}</p>
          {slug === "intent" && <StepDiscover kb={KB} persona={persona} onPersona={setPersona} meanings={meanings} onMeaning={(k, id) => setMeanings((m) => ({ ...m, [k]: id }))} />}
          {slug === "model" && <StepModel kb={KB} />}
          {slug === "sources" && <StepSources kb={KB} />}
          {slug === "context" && <StepExtract kb={KB} book={x.book} />}
          {slug === "messiness" && <TrapList kb={x.kb} book={x.book} resolved={resolved} rules={rules} onResolve={(id, r) => setResolved((m) => { const n = { ...m }; if (r) n[id] = r; else delete n[id]; return n; })} />}
          {slug === "ask" && <StepAnswer kb={KB} persona={persona} rules={rules} live={live} liveOn={liveOn} />}
          {slug === "learn" && <StepLearn kb={KB} rules={rules} metrics={metrics} onLearn={(r) => setRules((rs) => [...rs.filter((k) => k.key !== r.key), r])} onForget={(id) => setRules((rs) => rs.filter((r) => r.id !== id))} />}
          {slug === "launch" && <StepLaunch kb={KB} persona={persona} rules={rules} resolved={resolved} metrics={metrics} />}
        </section>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-paper-line pt-4">
          <button type="button" onClick={() => go(step - 1)} disabled={step === 1} className="min-h-[44px] rounded-xl border border-brand/30 bg-white px-4 text-sm font-semibold text-ink hover:bg-brand-soft disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">Back</button>
          {step < 8
            ? <button type="button" onClick={() => go(step + 1)} className="min-h-[44px] rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Next: {STEPS[step].short}</button>
            : <button type="button" onClick={() => go(1)} className="min-h-[44px] rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">Back to Step 1</button>}
        </div>
      </main>
      <StepWhyDialog slug={slug} open={why} onClose={() => setWhy(false)} example={{ label: "In Keyline's forecast week", ...examples[slug] }} />
    </div>
  );
}
