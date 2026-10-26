"use client";
/**
 * Step 6 of /procurement-demo: one request, two drafts written live side by side. Left, an
 * assistant with no company knowledge; right, the same request with what the context database
 * knows. Lines the knowledge changed carry a tag and their sources; gaps say "I don't know".
 * Then both drafts are scored against the same ten company checks.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { DOCS, docOf, type DocId } from "@/lib/procurement/acme";
import type { Draft, Line, Outcome } from "@/lib/procurement/draft";
import type { KB } from "@/lib/procurement/kb";
import type { Flow } from "@/lib/procurement/request";
import { ACT, CHAR_MS, DRAFT_DELAY, EXAMPLES, FLOW_LABEL, TYPE_MS, flowOf, type PScene } from "@/lib/procurement/script";
import { cx, progress, reveal, useNow } from "@/components/demo-player/clock";

type Phase = "type" | "draft" | "diff" | "gap" | "score";
type Side = "g" | "c";
/** Which check a paired line answers, so the generic draft's misses can be marked beside it. */
const PAIR_CHECK: Record<string, string> = { spec: "spec", pay: "pay", suppliers: "suppliers", sustain: "sustain", adjust: "adjust", target: "history", walk: "alt", sla: "sla", concessions: "concessions", current: "current" };

export interface WorkbenchProps {
  out: Record<Flow, Outcome>;
  scene: PScene;
  kb: KB;
  onFlow: (f: Flow) => void;
  onRun: (f: Flow, text: string) => void;
  onPause: () => void;
  onCite: (doc: DocId, facts: string[]) => void;
}

export function Workbench({ out, scene, kb, onFlow, onRun, onPause, onCite }: WorkbenchProps) {
  const now = useNow();
  const flow = flowOf(scene.id)!;
  const phase = scene.id.split("-")[1] as Phase;
  const o = out[flow];
  // What the visitor types, once they click into the box; until then the walkthrough types.
  const [edit, setEdit] = useState<string | null>(null);
  useEffect(() => setEdit(null), [flow, o.request.text]);
  const typed = phase === "type" ? Math.max(0, Math.floor((now - ACT) / TYPE_MS)) : Infinity;
  const value = edit ?? o.request.text.slice(0, typed);
  const chars = phase === "type" ? 0 : phase === "draft" ? Math.max(0, Math.floor((now - ACT - DRAFT_DELAY) / CHAR_MS)) : Infinity;
  const picked = phase !== "type" || now >= ACT;
  const pressed = phase === "draft" && now >= ACT && now < ACT + 300;
  const run = (text: string) => { setEdit(null); onRun(flow, text.trim() || o.request.text); };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="What to draft" className="inline-flex rounded-xl bg-paper-peri p-1">
          {(["rfq", "neg"] as Flow[]).map((f) => (
            <button key={f} role="tab" aria-selected={f === flow} data-cue={`tab-${f}`} onClick={() => onFlow(f)}
              className={cx("min-h-[34px] rounded-lg px-3 text-sm font-semibold transition-colors", f === flow ? "bg-white text-brand-deep shadow-sm" : "text-ink-soft hover:text-ink")}>
              <span aria-hidden>{f === "rfq" ? "📝" : "🤝"}</span> {FLOW_LABEL[f]}
            </button>
          ))}
        </div>
        <p className="ml-auto hidden text-xs text-ink-soft md:block"><b className="text-ink">Step 6 · Retrieval &amp; answer</b>: same request, two drafts. Only the knowledge differs.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run(edit ?? o.request.text); }} className="flex gap-2">
        <div data-cue={`input-${flow}`} className="relative min-w-0 flex-1">
          <label htmlFor="procurement-request" className="sr-only">Request</label>
          <input id="procurement-request" value={value} autoComplete="off" spellCheck={false}
            onChange={(e) => setEdit(e.target.value)} onFocus={() => { onPause(); setEdit((x) => x ?? o.request.text); }}
            className="h-10 w-full rounded-xl border border-paper-line bg-white px-3 text-sm text-ink shadow-sm placeholder:text-ink-faint focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            placeholder={flow === "rfq" ? "Create an RFQ for…" : "Prepare for a negotiation with…"} />
        </div>
        <button type="submit" data-cue={`draft-${flow}`} className={cx("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-brand-deep", pressed && "scale-95")}>
          Draft <span aria-hidden>▶</span>
        </button>
      </form>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="group" aria-label="Example requests">
        {EXAMPLES[flow].map((e, k) => {
          const on = picked && e.text === o.request.text;
          return (
            <button key={e.label} data-cue={`chip-${flow}-${k}`} onClick={() => run(e.text)} aria-pressed={on}
              className={cx("shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors", on ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line bg-white text-ink-soft hover:border-brand/40 hover:text-ink")}>
              {e.label}
            </button>
          );
        })}
      </div>
      <div data-cue="panes" className="grid min-h-0 flex-1 grid-rows-2 gap-2 md:grid-cols-2 md:grid-rows-1 md:gap-3">
        <Pane side="g" o={o} chars={chars} phase={phase} now={now} kb={kb} onCite={onCite} />
        <Pane side="c" o={o} chars={chars} phase={phase} now={now} kb={kb} onCite={onCite} />
      </div>
    </div>
  );
}

interface Seg { kind: "title" | "section" | "line"; text: string; start: number; line?: Line }
/** A draft as it types: title, then each section's title and lines, one after another. */
function layout(d: Draft): Seg[] {
  const segs: Seg[] = [];
  let at = 0;
  const push = (kind: Seg["kind"], text: string, line?: Line) => { segs.push({ kind, text, start: at, line }); at += text.length; };
  push("title", d.title);
  for (const s of d.sections) { push("section", s.title); for (const l of s.lines) push("line", l.text, l); }
  return segs;
}

function Pane({ side, o, chars, phase, now, kb, onCite }: { side: Side; o: Outcome; chars: number; phase: Phase; now: number; kb: KB; onCite: WorkbenchProps["onCite"] }) {
  const grounded = side === "c";
  const d = grounded ? o.grounded : o.generic;
  const segs = useMemo(() => layout(d), [d]);
  const end = segs.at(-1)!.start + segs.at(-1)!.text.length;
  const typing = phase === "draft" && chars < end;
  const body = useRef<HTMLDivElement>(null);
  // Follow the writing, like watching someone type.
  useEffect(() => { if (typing && body.current) body.current.scrollTop = body.current.scrollHeight; }, [chars, typing]);
  const reviewed = phase !== "type" && phase !== "draft";
  const mark = (pair?: string) => {
    if (grounded || !reviewed || !pair) return null;
    const c = o.checks.find((x) => x.id === PAIR_CHECK[pair]);
    return c && !c.generic.ok ? c.generic.note : null;
  };
  // What the moment points at: the payment lines (and their source), the targets, or the first "I don't know".
  const focusPair = phase === "diff" ? (o.flow === "rfq" ? "pay" : "target") : null;
  const firstGap = d.sections.flatMap((s) => s.lines).find((l) => l.tone === "gap");
  const score = grounded ? o.score.grounded : o.score.generic;
  const shown = phase === "score" ? Math.round(score * progress(now, 300, 900)) : null;

  return (
    <section aria-label={grounded ? "With company context" : "Generic AI"} className={cx("flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-white", grounded ? "border-brand/40 shadow-lift" : "border-paper-line")}>
      <header className={cx("flex items-center gap-2 border-b px-3 py-1.5", grounded ? "border-brand/20 bg-brand-soft" : "border-paper-line bg-paper")}>
        <span aria-hidden className="text-lg">{grounded ? "🧠" : "🤖"}</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-tight text-ink">{grounded ? "With company context" : "Generic AI"}</h3>
          <p className="truncate text-[11px] text-ink-soft">{grounded ? "Same AI, plus Acme Foods' knowledge" : "Same AI, no company knowledge"}</p>
        </div>
        {grounded && phase !== "type" && (
          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-brand-deep shadow-sm" style={reveal(phase === "draft" ? now : Infinity, ACT + 100)}
            title={`${o.lit} facts lit up in retrieval; the draft cites ${o.used.length}.`}>
            🔎 {o.used.length} facts · {o.docs.length} docs
          </span>
        )}
      </header>
      {/* Retrieval: the documents the facts behind this draft were found in. */}
      {grounded && phase !== "type" && (
        <p className="hidden shrink-0 items-center gap-1 overflow-hidden whitespace-nowrap border-b border-brand/10 px-3 py-1 text-[10.5px] text-ink-soft sm:flex" aria-label="Retrieved from">
          <span className="font-semibold text-brand-deep">Retrieved from</span>
          {o.docs.map((d, k) => (
            <span key={d} className="shrink-0 rounded-full bg-brand-soft px-1.5 py-px font-semibold text-brand-deep" style={reveal(phase === "draft" ? now : Infinity, ACT + 120 + 90 * k)}>
              {docOf(d).short} · {o.used.filter((f) => kb.byId.get(f)?.doc === d).length}
            </span>
          ))}
        </p>
      )}
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-3 py-2 text-[12.5px] leading-relaxed text-ink">
        {phase === "type" ? <p className="py-2 text-ink-faint">Waiting for a request…</p> : segs.map((s, k) => {
          if (chars < s.start) return null;
          const n = Math.min(s.text.length, chars - s.start);
          const done = n === s.text.length;
          const caret = !done && <span aria-hidden className="ml-px inline-block h-[1.05em] w-[2px] translate-y-[2px] bg-brand animate-demo-caret" />;
          if (s.kind === "title") return <h4 key={k} className="font-serif text-[15px] font-semibold leading-snug">{s.text.slice(0, n)}{caret}</h4>;
          if (s.kind === "section") return <p key={k} className="mt-2 text-[10px] font-bold uppercase tracking-wider text-ink-soft">{s.text.slice(0, n)}{caret}</p>;
          const l = s.line!;
          const note = done ? mark(l.pair) : null;
          const ring = (focusPair && l.pair === focusPair) || (phase === "gap" && l === firstGap);
          return (
            <Fragment key={k}>
              <div data-cue={l === firstGap && grounded ? "gap" : l.pair ? `line-${l.pair}-${side}` : undefined}
                className={cx("mt-0.5 rounded-lg px-1.5 py-0.5 transition-shadow",
                  l.tone === "gap" && "border-l-4 border-tint-amber-solid bg-tint-amber-soft text-tint-amber-ink",
                  l.tone === "warn" && "border-l-4 border-tint-rose-solid bg-tint-rose-soft text-tint-rose-ink",
                  grounded && !l.tone && l.tag && done && "bg-tint-teal-soft/60",
                  ring && (grounded ? "ring-2 ring-tint-teal-solid" : "ring-2 ring-tint-rose-solid"))}>
                {l.tone === "gap" && <span aria-hidden>🤷 </span>}
                {l.tone === "warn" && <span aria-hidden>⚠️ </span>}
                <span>{s.text.slice(0, n)}</span>{caret}
                {done && grounded && (l.tag || l.cites.length > 0) && (
                  <span className="ml-1 inline-flex flex-wrap items-center gap-1 align-middle animate-tour-rise">
                    {l.tag && <span className="rounded-full bg-tint-teal-solid px-1.5 py-px text-[10px] font-semibold text-white">✓ {l.tag}</span>}
                    <Cites line={l} kb={kb} cue={l.pair === "pay" ? "cite-pay" : undefined} onCite={onCite} />
                  </span>
                )}
                {note && <span className="mt-0.5 block text-[11px] font-medium text-bad">✗ {note}</span>}
              </div>
              {grounded && o.flow === "rfq" && phase === "diff" && l.pair === "pay" && now >= ACT + 150 && <Peek line={l} kb={kb} />}
            </Fragment>
          );
        })}
      </div>
      <footer className={cx("shrink-0 border-t px-3 py-1.5", grounded ? "border-brand/20" : "border-paper-line")}>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">Company fit</span>
          <span aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-paper-line">
            <span className={cx("block h-full rounded-full transition-[width] duration-300", grounded ? "bg-ok" : "bg-bad")} style={{ width: `${(shown ?? 0) * 10}%` }} />
          </span>
          <span className="font-serif text-lg font-semibold tabular-nums text-ink" data-cue={`score-${side}`}>{shown == null ? "–" : shown}/10</span>
        </div>
        {phase === "score" && (
          <ul className="mt-1 grid max-h-[9.5rem] gap-x-3 overflow-y-auto text-[11px] leading-snug xl:grid-cols-2" aria-label={`Company checks, ${grounded ? "with company context" : "generic AI"}`}>
            {o.checks.map((c, k) => {
              const v = grounded ? c.grounded : c.generic;
              return (
                <li key={c.id} className="flex min-w-0 items-baseline gap-1.5 py-px" style={reveal(now, 400 + 90 * k)} title={`${c.label}: ${v.note}`}>
                  <span aria-hidden className={cx("font-bold", v.ok ? "text-ok" : "text-bad")}>{v.ok ? "✓" : "✗"}</span>
                  <span className="min-w-0 truncate"><span className="sr-only">{v.ok ? "Pass: " : "Miss: "}</span><span className="font-medium text-ink">{c.label}</span>{!v.ok && <span className="text-bad"> · {v.note}</span>}</span>
                </li>
              );
            })}
          </ul>
        )}
      </footer>
    </section>
  );
}

/** A line's sources, one chip per document. */
function Cites({ line, kb, cue, onCite }: { line: Line; kb: KB; cue?: string; onCite: WorkbenchProps["onCite"] }) {
  const docs = DOCS.map((d) => d.id).filter((id) => line.cites.some((f) => kb.byId.get(f)?.doc === id));
  return (
    <>
      {docs.map((doc, k) => (
        <button key={doc} type="button" data-cue={k === 0 ? cue : undefined} onClick={() => onCite(doc, line.cites.filter((f) => kb.byId.get(f)?.doc === doc))}
          className="rounded-full border border-brand/30 bg-white px-1.5 py-px text-[10px] font-semibold text-brand-deep hover:bg-brand-soft" title={`Source: ${docOf(doc).title}`}>
          📎 {docOf(doc).short}
        </button>
      ))}
    </>
  );
}

/** The source passage behind a line, as if its citation had been clicked. */
function Peek({ line, kb }: { line: Line; kb: KB }) {
  const fct = kb.byId.get(line.cites[0]);
  if (!fct) return null;
  return (
    <figure className="my-1 ml-3 rounded-xl border border-brand/30 bg-white p-2 text-[11.5px] shadow-lift animate-tour-rise">
      <figcaption className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-deep">📎 {docOf(fct.doc).title}</figcaption>
      <blockquote className="rounded bg-tint-amber-soft px-1.5 py-1 text-ink">“{fct.quote}”</blockquote>
    </figure>
  );
}
