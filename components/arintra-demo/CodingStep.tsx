"use client";
/** Step 5: Ravi's de-identified note coded by a generic AI and by the AI with context, side by side, with an audit trail for every code. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Code } from "@/lib/demos/arintra/coder";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Chip, FILL, Head, SCREEN, T } from "./Parts";

/** One code on one line; its flag on a second, clamped line. The full story is in the audit trail. */
function CodeRow({ c, on, onPick, style }: { c: Code; on: boolean; onPick: () => void; style?: CSSProperties }) {
  const tone = c.flag?.level === "risk" ? "border-bad/40 bg-bad-soft/40" : c.flag?.level === "query" ? "border-tint-violet-line bg-tint-violet-soft/50" : c.flag?.level === "gap" ? "border-tint-amber-line bg-tint-amber-soft/50" : "border-paper-line bg-white";
  return (
    <li style={style}>
      <button type="button" data-cue={`code-${c.id}`} onClick={onPick} aria-pressed={on}
        className={cx("flex w-full flex-col rounded-lg border px-2 py-1 text-left text-[11px] transition-colors", tone, on && "ring-2 ring-brand")}>
        <span className="flex items-center gap-1.5">
          <code className="shrink-0 rounded bg-ink px-1.5 py-px font-mono text-[11px] font-bold text-white">{c.code}</code>
          <span className="min-w-0 flex-1 truncate font-semibold text-ink">{c.label}</span>
          {c.hcc && <Chip tone="teal">HCC</Chip>}
          <span className="shrink-0 text-ink-soft">{c.kind}</span>
        </span>
        {c.flag && <span className={cx("mt-0.5 truncate font-semibold", c.flag.level === "risk" ? "text-bad" : c.flag.level === "query" ? "text-tint-violet-ink" : "text-tint-amber-ink")}>{c.flag.level === "risk" ? "⚠ Denial risk: " : c.flag.level === "query" ? "❓ " : "△ "}{c.flag.text}</span>}
      </button>
    </li>
  );
}

/** The supporting sentence with a little of the note around it, scrolled into view inside its box. */
function NoteWith({ note, sentence }: { note: string; sentence: string }) {
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = box.current, mark = el?.querySelector("mark");
    if (el && mark) el.scrollTop = Math.max(0, (mark as HTMLElement).offsetTop - el.offsetTop - 24);
  }, [sentence]);
  const i = sentence ? note.indexOf(sentence) : -1;
  return (
    <pre ref={box} tabIndex={0} aria-label="De-identified note, supporting sentence highlighted" className="max-h-[92px] overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-paper p-2 font-sans text-[11px] leading-relaxed text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand">
      {i < 0 ? note : <>{note.slice(0, i)}<mark className="rounded bg-tint-amber-soft px-0.5 text-ink ring-1 ring-tint-amber-line">{sentence}</mark>{note.slice(i + sentence.length)}</>}
    </pre>
  );
}

const H = "mb-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-soft";

export function CodingStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[5], scene);
  const a = at("c-generic"), b = at("c-context"), c = at("c-audit"), d = at("c-hf");
  const [pick, setPick] = useState<string | null>(null);
  const auto = d >= ACT ? "c-hf" : c >= ACT ? "c-25" : null;
  const sel = pick ?? auto;
  const code = [...m.generic, ...m.context].find((x) => x.id === sel) ?? null;
  const choose = (id: string) => { onPause(); setPick(id); };
  const evidence = code ? [...new Set([...code.cards.flatMap((u) => u.evidence), ...(code.flag?.evidence ?? [])])] : [];
  return (
    <div className={SCREEN}>
      <Head n={5} sub={<>Same de-identified note for Ravi&apos;s visit on 4 Nov 2026. <T k="E/M" />, <T k="-25" /> and <T k="HCC" /> explained on hover. Click any code for its audit trail.</>} />
      <div className={cx("grid gap-2 lg:grid-cols-[1fr_1fr_1.15fr]", FILL)}>
        <section data-cue="generic" aria-label="Generic AI" className="min-w-0 rounded-2xl border border-paper-line bg-white p-2 shadow-card">
          <h3 className="text-sm font-semibold text-ink">Generic AI <span className="text-xs font-normal text-ink-soft">· no context, adds -25 whenever there is a procedure</span></h3>
          <ul className="mt-1 space-y-1">{m.generic.map((x, k) => <CodeRow key={x.id} c={x} on={sel === x.id} onPick={() => choose(x.id)} style={reveal(a, k * 220)} />)}</ul>
        </section>
        <section data-cue="context" aria-label="AI with context" className="min-w-0 rounded-2xl border border-brand/40 bg-white p-2 shadow-card" style={reveal(b, 0)}>
          <h3 className="text-sm font-semibold text-ink">AI with context <span className="text-xs font-normal text-ink-soft">· live Lakeview and Summit rules</span></h3>
          <ul className="mt-1 space-y-1">{m.context.map((x, k) => <CodeRow key={x.id} c={x} on={sel === x.id} onPick={() => choose(x.id)} style={reveal(b, 200 + k * 220)} />)}</ul>
        </section>
        <section aria-label="Audit trail" className="flex min-h-0 min-w-0 flex-col gap-1.5 rounded-2xl border border-paper-line bg-white p-2 text-[11px] shadow-card">
          <h3 className="text-sm font-semibold text-ink">Audit trail {code && <code className="ml-1 rounded bg-ink px-1.5 py-0.5 font-mono text-xs text-white">{code.code}</code>}</h3>
          {!code ? <p className="text-xs text-ink-soft">Click any code to see the sentence that supports it, the knowledge cards and rule versions used, and the evidence behind them.</p> : (
            <>
              <div><p className={H}>Supporting sentence</p><NoteWith note={m.note} sentence={code.sentence} /></div>
              <p className="line-clamp-3 text-ink"><b>Why:</b> {code.why}</p>
              <div>
                <p className={H}>Knowledge cards and versions</p>
                {code.cards.length ? <ul className="space-y-0.5">{code.cards.map((u) => <li key={u.key} className="truncate text-ink" title={u.text}><Chip tone="indigo">{u.v}</Chip> <b>{u.title}</b></li>)}</ul>
                  : <p className="text-bad">None. The generic AI uses no hospital or payer rules.</p>}
              </div>
              <div>
                <p className={H}>Source evidence</p>
                <ul className="space-y-0.5 text-ink-soft">{evidence.slice(0, 3).map((e) => <li key={e} className="truncate" title={e}>• {e}</li>)}</ul>
                {evidence.length > 3 && <p className="text-ink-soft">and {evidence.length - 3} more</p>}
              </div>
              {code.cards.length > 0 && <p className="rounded-lg bg-ok-soft px-2 py-1 font-semibold text-tint-teal-ink">The same audit trail can be reused as evidence in denial appeals.</p>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
