"use client";
/** Pieces every /arintra-demo step shares: the step heading with the synthetic badge, panels, term tooltips, chips and marked text. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "@/components/demo-player/clock";
import { GLOSSARY } from "@/lib/demos/arintra/glossary";
import { A_STEPS } from "@/lib/demos/arintra/script";
import type { Span } from "@/lib/demos/arintra/deid";

const state = (x: number) => (x === -Infinity ? "next" : x === Infinity ? "done" : "now");

export function Head({ n, sub, children }: { n: number; sub: ReactNode; children?: ReactNode }) {
  const s = A_STEPS.find((x) => x.n === n)!, of = A_STEPS.filter((x) => x.n > 0).length;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-lg">{s.emoji}</span>
      <div className="min-w-[13rem] flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-[10px] font-bold uppercase tracking-widest text-glow">
          {n === 0 ? "Before we start" : `Step ${n} of ${of}`}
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
export function Panel({ title, x, children, cue, className }: { title: ReactNode; x: number; children: ReactNode; cue?: string; className?: string }) {
  const st = state(x);
  return (
    <section data-cue={cue} className={cx("min-w-0 rounded-2xl border p-2.5 transition-colors duration-500", st === "now" ? "border-brand/50 bg-white shadow-lift" : st === "next" ? "border-dashed border-paper-edge bg-paper" : "border-paper-line bg-white", className)}>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-soft">{title}{st === "done" && <span className="text-tint-teal-ink">✓</span>}</h3>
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
export function Chip({ children, tone = "ink", className }: { children: ReactNode; tone?: keyof typeof TONES; className?: string }) {
  return <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold", TONES[tone], className)}>{children}</span>;
}

export type SourceStatus = "Not loaded" | "Raw" | "De-identified" | "Processed" | "Live";
const STATUS_TONE: Record<SourceStatus, keyof typeof TONES> = { "Not loaded": "ink", Raw: "rose", "De-identified": "violet", Processed: "cyan", Live: "teal" };
export const StatusChip = ({ s, cue }: { s: SourceStatus; cue?: string }) => <span data-cue={cue}><Chip tone={STATUS_TONE[s]}>{s === "Live" ? "● " : ""}{s}</Chip></span>;

/** The five sources' statuses in one line, as later steps move them along. */
export function StatusStrip({ status }: { status: Record<string, SourceStatus> }) {
  return (
    <ul aria-label="Source status" className="flex flex-wrap gap-1.5 text-[11px]">
      {Object.entries(status).map(([name, s]) => <li key={name} className="flex items-center gap-1 rounded-full border border-paper-line bg-white px-2 py-0.5 text-ink">{name}<StatusChip s={s} /></li>)}
    </ul>
  );
}

/**
 * Text with identifiers marked: red for pass 1, amber for the residual check. `clean` shows tokens
 * instead. `focus` (a span index) is scrolled into view inside the box, so a tall note never needs
 * the viewer to scroll.
 */
export function Marked({ raw, spans, clean, approved = true, className, label, focus }: { raw: string; spans: Span[]; clean?: boolean; approved?: boolean; className?: string; label?: string; focus?: number }) {
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = box.current, mark = el?.querySelector<HTMLElement>("mark[data-focus]");
    if (el && mark) el.scrollTop = Math.max(0, mark.offsetTop - el.offsetTop - el.clientHeight / 3);
  }, [focus, spans.length]);
  const out: ReactNode[] = [];
  let at = 0;
  spans.forEach((s, k) => {
    out.push(raw.slice(at, s.start));
    const residual = s.pass === 2;
    const text = clean && (!residual || approved) ? s.token : s.text;
    out.push(<mark key={k} data-focus={k === focus || undefined} data-cue={residual ? "residual-mark" : undefined} className={cx("rounded px-0.5", clean ? (residual && !approved ? "bg-tint-amber-soft text-tint-amber-ink ring-1 ring-tint-amber-line" : "bg-tint-violet-soft font-mono text-[0.92em] text-tint-violet-ink") : residual ? "bg-tint-amber-soft text-tint-amber-ink ring-1 ring-tint-amber-line" : "bg-bad-soft text-bad ring-1 ring-bad/30")}>{text}</mark>);
    at = s.end;
  });
  out.push(raw.slice(at));
  return <pre ref={box} tabIndex={0} aria-label={label} className={cx("overflow-y-auto whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand", className)}>{out}</pre>;
}
