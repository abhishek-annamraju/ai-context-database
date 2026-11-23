"use client";
/** Pieces every /hevo-demo step shares: the heading with the synthetic badge, panels, tooltips, chips, trust badges, answer cards and the "What Hevo adds" strip. */
import { useId, useState, type ReactNode } from "react";
import { cx, reveal } from "@/components/demo-player/clock";
import type { Card } from "@/lib/demos/hevo/answer";
import { GLOSSARY } from "@/lib/demos/hevo/glossary";
import type { Trust } from "@/lib/demos/hevo/health";
import { HEVO_ADDS, H_STEPS } from "@/lib/demos/hevo/script";
import { when } from "@/lib/demos/hevo/types";

const state = (x: number) => (x === -Infinity ? "next" : x === Infinity ? "done" : "now");

export function Head({ n, sub, children }: { n: number; sub: ReactNode; children?: ReactNode }) {
  const s = H_STEPS.find((x) => x.n === n)!;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-lg">{s.emoji}</span>
      <div className="min-w-[13rem] flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-[10px] font-bold uppercase tracking-widest text-glow">
          Step {n} of {H_STEPS.length}
          <span className="rounded-full bg-tint-amber-soft px-2 py-px text-[10px] font-bold normal-case tracking-normal text-tint-amber-ink">Synthetic data only</span>
        </p>
        <h2 className="font-serif text-lg font-semibold leading-tight text-ink lg:text-xl">{s.title}</h2>
        <p className="line-clamp-2 text-xs text-ink-soft">{sub}</p>
      </div>
      {children}
    </div>
  );
}

/** Each step's root: natural height on phones; on wider screens exactly the stage's height, scrolling only if a short window can't fit it. */
export const SCREEN = "flex flex-col gap-2 sm:h-full sm:min-h-0 sm:overflow-y-auto sm:overscroll-contain";
/** The part of a screen that takes the remaining height. */
export const FILL = "min-h-0 sm:flex-1";

/** A section that lights up while the walkthrough is on it; a dashed outline while it's still to come. */
export function Panel({ title, x, children, cue, className, right }: { title: ReactNode; x: number; children: ReactNode; cue?: string; className?: string; right?: ReactNode }) {
  const st = state(x);
  return (
    <section data-cue={cue} className={cx("min-w-0 rounded-2xl border p-2.5 transition-colors duration-500", st === "now" ? "border-brand/50 bg-white shadow-lift" : st === "next" ? "border-dashed border-paper-edge bg-paper" : "border-paper-line bg-white", className)}>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft">{title}{st === "done" && <span className="text-tint-teal-ink">✓</span>}{right && <span className="ml-auto normal-case tracking-normal">{right}</span>}</h3>
      {children}
    </section>
  );
}

/** A term with a one-line explanation on hover or focus. */
export function T({ k, children }: { k: string; children?: ReactNode }) {
  const id = useId();
  return (
    <span className="group relative inline-block">
      <button type="button" aria-describedby={id} className="cursor-help font-semibold text-inherit underline decoration-dotted underline-offset-2">{children ?? k}</button>
      <span role="tooltip" id={id} className="pointer-events-none invisible absolute bottom-full left-0 z-30 mb-1 w-56 rounded-lg bg-ink px-2.5 py-1.5 text-left text-xs font-normal normal-case leading-snug tracking-normal text-white opacity-0 shadow-lift transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">{GLOSSARY[k] ?? k}</span>
    </span>
  );
}

const TONES = { amber: "bg-tint-amber-soft text-tint-amber-ink", teal: "bg-tint-teal-soft text-tint-teal-ink", violet: "bg-tint-violet-soft text-tint-violet-ink", rose: "bg-tint-rose-soft text-tint-rose-ink", cyan: "bg-tint-cyan-soft text-tint-cyan-ink", indigo: "bg-tint-indigo-soft text-tint-indigo-ink", ink: "bg-paper-peri text-ink" };
export type Tone = keyof typeof TONES;
export function Chip({ children, tone = "ink", className, title }: { children: ReactNode; tone?: Tone; className?: string; title?: string }) {
  return <span title={title} className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold", TONES[tone], className)}>{children}</span>;
}

const TRUST: Record<Trust, { label: string; tone: Tone; dot: string }> = { ready: { label: "Ready", tone: "teal", dot: "●" }, warning: { label: "Ready, with a warning", tone: "amber", dot: "▲" }, "not-ready": { label: "Not ready", tone: "rose", dot: "■" } };
/** Shape as well as colour, so status never depends on colour alone. */
export const TrustBadge = ({ s, label }: { s: Trust; label?: string }) => <Chip tone={TRUST[s].tone}><span aria-hidden className="mr-1">{TRUST[s].dot}</span>{label ?? TRUST[s].label}</Chip>;

/** The line every step ends on. */
export function HevoAdds({ n, x }: { n: number; x: number }) {
  return (
    <p data-cue="hevo-adds" style={reveal(x === -Infinity ? Infinity : x, 0)} className="flex shrink-0 flex-wrap items-baseline gap-x-2 rounded-xl border border-brand/30 bg-brand-soft px-3 py-1.5 text-xs text-ink">
      <b className="text-brand-deep">What does Hevo uniquely add here?</b><span>{HEVO_ADDS[n]}</span>
    </p>
  );
}

const SRC_TONE: Record<string, Tone> = { Stripe: "violet", Zendesk: "amber", Fathom: "cyan", Salesforce: "indigo", LaunchDarkly: "rose", Pipeline: "teal", Lineage: "teal" };

/** One answer, in the same anatomy for everyone: answer, evidence, trust, confidence, action, what's hidden. */
/** How a message reached someone without them asking. */
export interface Sent { channel: string; sent: string; scheduled: string; why: string; held?: { until: string; why: string }; alerts?: { ts: string; text: string }[]; quiet?: string }

export function AnswerCard({ c, x, push }: { c: Card; x: number; push?: Sent }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <article aria-label={push ? `Message to ${c.askerName}` : `Answer for ${c.askerName}`} className="grid min-h-0 gap-2 text-xs lg:grid-cols-[1.25fr_1fr]">
      <div className="min-w-0 space-y-1.5">
        {push ? (
          <>
            <p className="flex flex-wrap items-center gap-1.5 text-ink-soft"><span aria-hidden>📨</span>Sent to <b className="text-ink">{c.askerName}</b>{c.askerRole} · {push.channel} · {when(push.sent)}<Chip tone="violet">nobody asked</Chip></p>
            {push.held && <p className="rounded-lg border border-tint-amber-line bg-tint-amber-soft px-2 py-1 text-tint-amber-ink"><b>Due {push.scheduled.slice(11)}, held until {push.held.until.slice(11)}.</b> {push.held.why}</p>}
            {push.alerts && <ol className="space-y-0.5 rounded-lg bg-paper px-2 py-1 text-ink">{push.alerts.map((a) => <li key={a.ts}><b className="tabular-nums">{a.ts.slice(11)}</b> {a.text}</li>)}</ol>}
            <p className="rounded-lg bg-paper px-2 py-1 text-ink"><b>Why now:</b> {push.why}</p>
          </>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-1.5 text-ink-soft"><b className="text-ink">{c.askerName}</b>{c.askerRole} · asked {when(c.asOf)}{c.via && <Chip tone="indigo">via <T k="MCP" /></Chip>}</p>
            <p className="rounded-lg bg-paper px-2 py-1 font-semibold text-ink">“{c.question}”</p>
          </>
        )}
        <p data-cue="answer" className="text-sm font-semibold leading-snug text-ink" style={reveal(x, 300)}>{c.answer}</p>
        {c.points.length > 0 && <ul className="space-y-0.5 text-ink" style={reveal(x, 900)}>{c.points.map((p) => <li key={p} className="line-clamp-2">{p}</li>)}</ul>}
        {c.talkTrack && <p className="rounded-lg border border-tint-teal-line bg-tint-teal-soft px-2 py-1 text-tint-teal-ink" style={reveal(x, 1500)}><b>Talk track:</b> {c.talkTrack}</p>}
        {c.note && <p className="rounded-lg border border-tint-teal-line bg-tint-teal-soft px-2 py-1 text-tint-teal-ink" style={reveal(x, 1500)}><b>Ready to send:</b> {c.note}</p>}
      </div>
      <div className="min-w-0 space-y-1.5" style={reveal(x, 1100)}>
        <div className="flex flex-wrap items-center gap-1.5"><TrustBadge s={c.trust.status} /><Chip tone={c.confidence.level === "High" ? "teal" : "amber"} title={c.confidence.why}>Confidence: {c.confidence.level}</Chip></div>
        <p className="text-ink-soft">{c.trust.note}</p>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">Evidence</p>
          <ul className="space-y-0.5">
            {c.evidence.slice(0, 6).map((e) => (
              <li key={e.ref}>
                <button type="button" aria-expanded={open === e.ref} onClick={() => setOpen(open === e.ref ? null : e.ref)} className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 text-left hover:bg-paper">
                  <Chip tone={SRC_TONE[e.source] ?? "ink"}>{e.source}</Chip>
                  <code className="shrink-0 font-mono text-[10.5px] text-ink-soft">{e.ref.length > 14 ? `${e.ref.slice(0, 12)}…` : e.ref}</code>
                  <span className={cx("min-w-0 text-ink", open === e.ref ? "" : "truncate")}>{e.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {c.action && <p className="rounded-lg bg-brand-soft px-2 py-1 text-ink"><b>Do next:</b> {c.action.text} <span className="text-ink">Owner: {c.action.owner}.</span></p>}
        <p className="text-ink-soft"><b className="text-ink">Not shown to {c.askerName.split(" ")[0]}:</b> {c.hidden}</p>
      </div>
    </article>
  );
}

/** They can still ask: one suggested follow-up, answered by the same engine. */
export function FollowUp({ q, c, x, at }: { q: string; c: Card; x: number; at: number }) {
  const [mine, setMine] = useState(false);
  const shown = mine || x >= at;
  return (
    <div data-cue="follow-up" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-paper-line bg-paper px-2 py-1.5 text-xs">
      <span className="font-semibold text-ink-soft">💬 They can still ask:</span>
      <button type="button" aria-expanded={shown} onClick={() => setMine(true)} className="min-h-[28px] rounded-lg border border-brand/40 bg-white px-2 font-semibold text-brand-deep hover:bg-brand-soft">“{q}”</button>
      {shown && <span role="status" className="min-w-0 flex-1 text-ink"><b>→</b> {c.answer}</span>}
    </div>
  );
}
