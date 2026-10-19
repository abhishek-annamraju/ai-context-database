"use client";
/**
 * "Why this step?": what the step is for and how it compares with plain RAG and other context
 * tools. It opens by itself the first time someone reaches a step (see Shell), and on demand
 * from the ⓘ buttons. A native modal dialog: focus stays inside, Esc closes it.
 */
import { useEffect, useRef, useState } from "react";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";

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
  return (
    <dialog ref={dlg} aria-labelledby={`why-${slug}`} onClose={onClose} onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}
      className="m-auto max-h-[88vh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-paper-line bg-white p-0 text-ink shadow-lift backdrop:bg-ink/40 open:animate-stage-in">
      {/* The content is only in the page while it's open, so it never clutters search or screen readers. */}
      {open && <div className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-glow">{step ? `Step ${step.n} of ${STEPS.length}` : "Overview"} · why it exists</p>
            <h2 id={`why-${slug}`} className="font-serif text-xl font-semibold leading-tight">Why {w.title}?</h2>
          </div>
          <button type="button" onClick={() => dlg.current?.close()} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-paper hover:text-ink">✕</button>
        </div>
        <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-ink"><span className="font-semibold">The need. </span>{w.need}</p>
        <div>
          <h3 className="text-sm font-semibold">What it does</h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{w.does.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Compared with</h3>
          <dl className="mt-1.5 grid gap-2 text-sm sm:grid-cols-3">
            <div className="rounded-xl border border-paper-line p-3"><dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Plain RAG</dt><dd className="mt-1">{w.compare.rag}</dd></div>
            <div className="rounded-xl border border-paper-line p-3"><dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Other context tools</dt><dd className="mt-1">{w.compare.others}</dd></div>
            <div className="rounded-xl border-2 border-brand bg-brand-soft p-3"><dt className="text-xs font-semibold uppercase tracking-wide text-brand-deep">{step ? "This step" : "This app"}</dt><dd className="mt-1">{w.compare.here}</dd></div>
          </dl>
          <p className="mt-1.5 text-xs text-ink-soft">Other context tools: semantic layers and metric stores, data catalogs, text-to-SQL copilots and knowledge graphs, described by what they typically do.</p>
        </div>
        <p className="border-t border-paper-line pt-3 text-sm"><span className="font-semibold">For example: </span>{w.example}</p>
        <div className="flex flex-wrap items-center gap-3 border-t border-paper-line pt-3">
          <ol className="flex items-center gap-1" aria-label="The steps">
            {STEPS.map((s) => <li key={s.slug} aria-current={s.slug === slug ? "step" : undefined} title={`Step ${s.n}: ${s.short}`} className={`h-1.5 rounded-full ${s.slug === slug ? "w-5 bg-brand" : step && s.n < step.n ? "w-1.5 bg-brand/50" : "w-1.5 bg-paper-line"}`} />)}
          </ol>
          {onTipsOff && (
            <label className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
              <input type="checkbox" checked={off} onChange={(e) => { setOff(e.target.checked); onTipsOff(e.target.checked); }} className="accent-brand" />
              Don&apos;t show tips for other steps
            </label>
          )}
          <button ref={ok} type="button" onClick={() => dlg.current?.close()} className="ml-auto inline-flex min-h-[40px] items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-deep">Got it</button>
        </div>
      </div>}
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
