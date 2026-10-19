"use client";
/**
 * "Why this step?": a short, bright card per step: what it's for, three things it does, and how
 * it compares with plain RAG and other context tools. It opens by itself the first time someone reaches a step (see Shell), and on demand
 * from the ⓘ buttons. A native modal dialog: focus stays inside, Esc closes it.
 */
import { useEffect, useRef, useState } from "react";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";
import { tour } from "@/lib/theme";

export type WhyKey = keyof typeof STEP_WHY;
export const isWhyKey = (k: string): k is WhyKey => k in STEP_WHY;

export function StepWhyDialog({ slug, open, onClose, onTipsOff }: { slug: WhyKey; open: boolean; onClose: () => void; onTipsOff?: (off: boolean) => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [off, setOff] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    // Focus "Got it", not the close button the browser would pick first.
    if (open && !d.open) { d.showModal(); requestAnimationFrame(() => ok.current?.focus()); }
    if (!open && d.open) d.close();
  }, [open]);
  const w = STEP_WHY[slug];
  const step = STEPS.find((s) => s.slug === slug);
  const at = step ? step.n : 0;
  const delay = (ms: number) => ({ animationDelay: `${ms}ms` });
  return (
    <dialog ref={dlg} aria-label={`Why ${w.title}?`} onClose={onClose} onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}
      className="m-auto max-h-[92vh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto overflow-x-hidden rounded-3xl border-0 bg-white p-0 text-ink shadow-lift backdrop:bg-ink/50 backdrop:backdrop-blur-sm open:animate-stage-in">
      {/* The content is only in the page while it's open, so it never clutters search or screen readers. */}
      {open && <>
        <div className="relative overflow-hidden px-6 pb-7 pt-6 text-center text-white" style={{ backgroundImage: tour[at] }}>
          {/* Sparkles: decoration only. */}
          {[["12%", "22%", 0], ["84%", "18%", 600], ["20%", "78%", 1200], ["78%", "70%", 300], ["50%", "10%", 900]].map(([x, y, d]) => (
            <span key={`${x}${y}`} aria-hidden className="absolute h-2 w-2 rounded-full bg-white/80 animate-tour-float" style={{ left: x as string, top: y as string, ...delay(d as number) }} />
          ))}
          <button type="button" onClick={() => dlg.current?.close()} aria-label="Close" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30">✕</button>
          <p className="inline-block rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-widest">{step ? `Step ${step.n} of ${STEPS.length}` : "Welcome"}</p>
          <div aria-hidden className="mx-auto mt-4 grid h-24 w-24 place-items-center rounded-full bg-white text-5xl shadow-lift ring-8 ring-white/25 animate-tour-pop">{w.emoji}</div>
          <h2 className="mt-4 font-serif text-2xl font-semibold leading-tight animate-tour-rise" style={delay(150)}>{w.headline}</h2>
          <p className="mt-1 text-sm font-medium text-white/90 animate-tour-rise" style={delay(250)}>{w.tagline}</p>
        </div>
        <div className="space-y-4 px-5 pb-5 pt-4">
          <ul className="grid grid-cols-3 gap-2" aria-label="What it does">
            {w.chips.map(([icon, label], i) => (
              <li key={label} className="flex flex-col items-center gap-1 rounded-2xl bg-paper px-2 py-3 text-center animate-tour-rise" style={delay(320 + i * 90)}>
                <span aria-hidden className="text-2xl">{icon}</span>
                <span className="text-xs font-semibold leading-tight text-ink">{label}</span>
              </li>
            ))}
          </ul>
          <ul className="grid grid-cols-3 gap-2 text-center" aria-label="Compared with">
            <li className="rounded-2xl bg-tint-rose-soft px-2 py-2.5 animate-tour-rise" style={delay(600)}>
              <span aria-hidden className="block text-lg font-bold text-tint-rose-ink">✗</span>
              <span className="block text-[10px] font-bold uppercase tracking-wide text-tint-rose-ink">Plain RAG</span>
              <span className="block text-xs text-ink">{w.vs.rag}</span>
            </li>
            <li className="rounded-2xl bg-tint-amber-soft px-2 py-2.5 animate-tour-rise" style={delay(680)}>
              <span aria-hidden className="block text-lg font-bold text-tint-amber-ink">~</span>
              <span className="block text-[10px] font-bold uppercase tracking-wide text-tint-amber-ink">Other tools</span>
              <span className="block text-xs text-ink">{w.vs.others}</span>
            </li>
            <li className="rounded-2xl bg-tint-teal-solid px-2 py-2.5 text-white shadow-lift ring-2 ring-tint-teal-line animate-tour-pop" style={delay(780)}>
              <span aria-hidden className="block text-lg font-bold">✓</span>
              <span className="block text-[10px] font-bold uppercase tracking-wide">{step ? "This step" : "This app"}</span>
              <span className="block text-xs font-semibold">{w.vs.here}</span>
            </li>
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <ol className="flex items-center gap-1" aria-label="The steps">
              {STEPS.map((s) => <li key={s.slug} aria-current={s.slug === slug ? "step" : undefined} title={`Step ${s.n}: ${s.short}`} className={`h-1.5 rounded-full ${s.slug === slug ? "w-5 bg-brand" : s.n < at ? "w-1.5 bg-brand/50" : "w-1.5 bg-paper-line"}`} />)}
            </ol>
            <button ref={ok} type="button" onClick={() => dlg.current?.close()} className="ml-auto inline-flex min-h-[40px] items-center rounded-full px-5 text-sm font-bold text-white shadow-lift hover:opacity-90" style={{ backgroundImage: tour[at] }}>Got it</button>
          </div>
          {onTipsOff && (
            <label className="flex items-center gap-1.5 text-xs text-ink-soft">
              <input type="checkbox" checked={off} onChange={(e) => { setOff(e.target.checked); onTipsOff(e.target.checked); }} className="accent-brand" />
              Don&apos;t show tips for other steps
            </label>
          )}
        </div>
      </>}
    </dialog>
  );
}

export function StepWhyButton({ slug, variant = "icon", className = "" }: { slug: WhyKey; variant?: "icon" | "text"; className?: string }) {
  const [open, setOpen] = useState(false);
  const step = STEPS.find((s) => s.slug === slug);
  const name = step ? step.short : "Overview";
  return (
    <>
      {variant === "icon" ? (
        <button type="button" onClick={() => setOpen(true)} aria-label={`Why ${name}?`} title={`Why ${name}?`}
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${className}`}>
          <span aria-hidden>ⓘ</span>
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-1 rounded-md text-xs font-semibold text-brand-deep hover:underline ${className}`}>
          <span aria-hidden>ⓘ</span> Why this step?
        </button>
      )}
      <StepWhyDialog slug={slug} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
