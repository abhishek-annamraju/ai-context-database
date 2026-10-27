"use client";
/**
 * Pieces the /revenue-gtm-demo screens share with the app's own step pages: the step heading with
 * "Why this step?" and its to-do line, panels that light up as the walkthrough reaches them, the
 * progress ring, the view tabs a page switches between, and a system's connection status.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/demo-player/clock";
import { R_STEPS, type RSceneId } from "@/lib/demos/revenue/script";

const state = (x: number) => (x === -Infinity ? "next" : x === Infinity ? "done" : "now");

/** A screen's heading: the step, its name, one line about it, "Why this step?", and what to do here. */
export function Head({ n, sub, todo, onWhy, children }: { n: number; sub: string; todo?: string; onWhy: () => void; children?: ReactNode }) {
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
        {todo && <p className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-brand-soft px-2 py-1 text-xs font-medium text-brand-deep"><span aria-hidden>→</span> {todo}</p>}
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

/** A progress ring, as on the app's Step 2 cards and Step 5 score. */
export function Ring({ value, total, size = 28, label, children }: { value: number; total: number; size?: number; label: string; children?: ReactNode }) {
  const r = size / 2 - Math.max(3, size / 10), c = 2 * Math.PI * r, f = total ? Math.min(1, value / total) : 0;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={Math.max(3, size / 10)} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={Math.max(3, size / 10)} strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />
      </svg>
      {children && <span aria-hidden className="absolute inset-0 grid place-items-center">{children}</span>}
    </span>
  );
}

/** The views a step page switches between. Each tab jumps to the moment that shows it. */
export function ViewTabs({ label, views, current, onScene }: { label: string; views: [RSceneId, string][]; current: RSceneId; onScene: (s: RSceneId) => void }) {
  const row = useRef<HTMLDivElement>(null);
  // On a narrow screen the row scrolls sideways: keep the chosen tab in view.
  useEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (el && on) el.scrollLeft += on.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  return (
    <div ref={row} role="tablist" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-paper-line bg-white p-1 shadow-card">
      {views.map(([id, text]) => (
        <button key={id} type="button" role="tab" aria-selected={current === id} onClick={() => onScene(id)}
          className={cx("min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors sm:text-sm", current === id ? "bg-brand text-white" : "text-ink hover:bg-brand-soft")}>{text}</button>
      ))}
    </div>
  );
}

/** Connected, or streaming live, as on the app's Step 3 cards. */
export function Status({ live }: { live?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-xs font-medium", live ? "text-tint-amber-ink" : "text-tint-teal-ink")}>
      <span aria-hidden className={cx("h-2 w-2 rounded-full", live ? "bg-tint-amber-solid" : "bg-ok")} />
      {live ? "Streaming live" : "Connected"}
    </span>
  );
}
