"use client";
/**
 * "Why this step?": a short, bright card per step: a badge, a headline, three things it does,
 * and the context-first approach next to a conventional retrieval-first (RAG) workflow. It opens by itself the first time someone reaches a step (see Shell), and on demand
 * from the ⓘ buttons. A native modal dialog: focus stays inside, Esc closes it.
 */
import { useEffect, useRef, useState } from "react";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";
import { tour } from "@/lib/theme";

export type WhyKey = keyof typeof STEP_WHY;
export const isWhyKey = (k: string): k is WhyKey => k in STEP_WHY;

/** `example`: an optional worked example for this step (a demo's data), shown under the comparison. */
export function StepWhyDialog({ slug, open, onClose, onTipsOff, example }: { slug: WhyKey; open: boolean; onClose: () => void; onTipsOff?: (off: boolean) => void; example?: { label: string; rag: string; here: string } }) {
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
        <div className="relative overflow-hidden px-6 pb-5 pt-5 text-center text-white" style={{ backgroundImage: tour[at] }}>
          {/* Sparkles: decoration only. */}
          {[["10%", "30%", 0], ["88%", "40%", 600], ["18%", "80%", 1200], ["80%", "78%", 300], ["30%", "12%", 900]].map(([x, y, d]) => (
            <span key={`${x}${y}`} aria-hidden className="absolute h-2 w-2 rounded-full bg-white/80 animate-tour-float" style={{ left: x as string, top: y as string, ...delay(d as number) }} />
          ))}
          <p className="absolute left-4 top-4 text-[10px] font-bold uppercase tracking-widest text-white/80">{step ? `Step ${step.n} of ${STEPS.length}` : "Overview"}</p>
          <button type="button" onClick={() => dlg.current?.close()} aria-label="Close" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30">✕</button>
          <div aria-hidden className="mx-auto mt-5 grid h-16 w-16 place-items-center rounded-full bg-white text-4xl shadow-lift ring-8 ring-white/25 animate-tour-pop">{w.emoji}</div>
          <p className="mx-auto mt-3 inline-block max-w-[90%] rounded-[1.2em] bg-white/20 px-3 py-1 text-[11px] font-bold uppercase leading-snug tracking-widest [text-wrap:balance] animate-tour-rise" style={delay(120)}>{w.badge}</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight animate-tour-rise" style={delay(200)}>{w.headline}</h2>
        </div>
        <div className="space-y-3 px-5 pb-5 pt-4">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-soft">What it does</h3>
            <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
              {w.does.map(([icon, label], i) => (
                <li key={label} className="flex items-center gap-2 rounded-xl bg-paper px-2.5 py-2 text-left sm:flex-col sm:text-center animate-tour-rise" style={delay(300 + i * 90)}>
                  <span aria-hidden className="text-xl">{icon}</span>
                  <span className="text-xs font-semibold leading-tight text-ink">{label}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-1.5" aria-label="Compared with">
            <li className="flex items-start gap-2.5 rounded-xl bg-paper-peri px-3 py-2 animate-tour-rise" style={delay(600)}>
              <span aria-hidden className="text-base leading-5">❌</span>
              <span className="text-sm text-ink-soft"><span className="font-semibold text-ink">Traditional RAG: </span>{w.rag}</span>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl bg-brand px-3 py-2.5 text-white shadow-lift animate-tour-pop" style={delay(720)}>
              <span aria-hidden className="text-base leading-5">✅</span>
              <span className="text-sm"><span className="font-bold">Context Database: </span>{w.here}</span>
            </li>
          </ul>
          {example && (
            <div className="rounded-xl border border-paper-line bg-paper px-3 py-2 animate-tour-rise" style={delay(820)}>
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-soft">{example.label}</h3>
              <ul className="mt-1.5 space-y-1.5 text-sm">
                <li className="flex items-start gap-2"><span aria-hidden className="leading-5">❌</span><span className="text-ink-soft"><span className="font-semibold text-ink">Plain RAG: </span>{example.rag}</span></li>
                <li className="flex items-start gap-2"><span aria-hidden className="leading-5">✅</span><span className="text-ink"><span className="font-semibold">With context: </span>{example.here}</span></li>
              </ul>
            </div>
          )}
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
