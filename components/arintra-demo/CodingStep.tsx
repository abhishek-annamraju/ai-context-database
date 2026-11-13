"use client";
/** Step 5: Ravi's de-identified note coded by a generic AI and by the AI with context, side by side, with an audit trail for every code. */
import { useEffect, useRef, useState } from "react";
import { cx, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Code } from "@/lib/demos/arintra/coder";
import type { Model } from "@/lib/demos/arintra/model";
import { STEP_SCENES, type ASceneId } from "@/lib/demos/arintra/script";
import { Chip, Head, T } from "./Parts";

const KIND_TERM: Record<string, string> = { "E/M": "E/M", CPT: "CPT", "ICD-10": "ICD-10", Modifier: "HCPCS", Query: "CDI" };

function CodeRow({ c, on, onPick, style }: { c: Code; on: boolean; onPick: () => void; style?: React.CSSProperties }) {
  const tone = c.flag?.level === "risk" ? "border-bad/40 bg-bad-soft/40" : c.flag?.level === "query" ? "border-tint-violet-line bg-tint-violet-soft/50" : c.flag?.level === "gap" ? "border-tint-amber-line bg-tint-amber-soft/50" : "border-paper-line bg-white";
  return (
    <li style={style}>
      <button type="button" data-cue={`code-${c.id}`} onClick={onPick} aria-pressed={on}
        className={cx("flex w-full flex-col rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors", tone, on && "ring-2 ring-brand")}>
        <span className="flex flex-wrap items-center gap-1.5">
          <code className="rounded bg-ink px-1.5 py-0.5 font-mono text-[12px] font-bold text-white">{c.code}</code>
          <span className="min-w-0 flex-1 font-semibold text-ink">{c.label}</span>
          <Chip>{c.kind}</Chip>
          {c.hcc && <Chip tone="teal">HCC</Chip>}
        </span>
        {c.flag && <span className={cx("mt-1 font-semibold", c.flag.level === "risk" ? "text-bad" : c.flag.level === "query" ? "text-tint-violet-ink" : "text-tint-amber-ink")}>{c.flag.level === "risk" ? "⚠ Denial risk: " : c.flag.level === "query" ? "❓ " : "△ "}{c.flag.text}</span>}
      </button>
    </li>
  );
}

/** The de-identified note with one sentence highlighted, scrolled into view inside its box. */
function NoteWith({ note, sentence }: { note: string; sentence: string }) {
  const box = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = box.current, mark = el?.querySelector("mark");
    if (el && mark) el.scrollTop = Math.max(0, (mark as HTMLElement).offsetTop - el.offsetTop - 40);
  }, [sentence]);
  const i = sentence ? note.indexOf(sentence) : -1;
  return (
    <pre ref={box} tabIndex={0} aria-label="De-identified note, supporting sentence highlighted" className="max-h-[180px] overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-paper p-2.5 font-sans text-[11.5px] leading-relaxed text-ink outline-none focus-visible:ring-2 focus-visible:ring-brand">
      {i < 0 ? note : <>{note.slice(0, i)}<mark className="rounded bg-tint-amber-soft px-0.5 text-ink ring-1 ring-tint-amber-line">{sentence}</mark>{note.slice(i + sentence.length)}</>}
    </pre>
  );
}

export function CodingStep({ scene, m, onPause }: { scene: ASceneId; m: Model; onPause: () => void }) {
  const at = useSceneTime(STEP_SCENES[5], scene);
  const a = at("c-generic"), b = at("c-context"), c = at("c-audit"), d = at("c-hf");
  const [pick, setPick] = useState<string | null>(null);
  const auto = d >= ACT ? "c-hf" : c >= ACT ? "c-25" : null;
  const sel = pick ?? auto;
  const all = [...m.generic, ...m.context];
  const code = all.find((x) => x.id === sel) ?? null;
  const choose = (id: string) => { onPause(); setPick(id); };
  return (
    <div className="flex flex-col gap-3">
      <Head n={5} sub={<>Same de-identified note for Ravi&apos;s visit on 4 Nov 2026. <T k="E/M" />, <T k="CPT" />, <T k="ICD-10" />, <T k="-25" /> and <T k="HCC" /> explained on hover. Click any code for its audit trail.</>} />
      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1.1fr]">
        <section data-cue="generic" aria-label="Generic AI" className="min-w-0 rounded-2xl border border-paper-line bg-white p-3 shadow-card">
          <h3 className="text-sm font-semibold text-ink">Generic AI <span className="font-normal text-ink-soft">· no context</span></h3>
          <p className="mb-2 text-[11px] text-ink-soft">Maps words to codes. Adds -25 whenever a procedure is done.</p>
          <ul className="space-y-1.5">{m.generic.map((x, k) => <CodeRow key={x.id} c={x} on={sel === x.id} onPick={() => choose(x.id)} style={reveal(a, k * 220)} />)}</ul>
        </section>
        <section data-cue="context" aria-label="AI with context" className="min-w-0 rounded-2xl border border-brand/40 bg-white p-3 shadow-card" style={reveal(b, 0)}>
          <h3 className="text-sm font-semibold text-ink">AI with context <span className="font-normal text-ink-soft">· Lakeview and Summit rules</span></h3>
          <p className="mb-2 text-[11px] text-ink-soft">Uses the live knowledge cards for the date of service.</p>
          <ul className="space-y-1.5">{m.context.map((x, k) => <CodeRow key={x.id} c={x} on={sel === x.id} onPick={() => choose(x.id)} style={reveal(b, 200 + k * 220)} />)}</ul>
        </section>
        <section aria-label="Audit trail" className="min-w-0 rounded-2xl border border-paper-line bg-white p-3 shadow-card">
          <h3 className="text-sm font-semibold text-ink">Audit trail {code && <code className="ml-1 rounded bg-ink px-1.5 py-0.5 font-mono text-xs text-white">{code.code}</code>}</h3>
          {!code ? <p className="mt-1 text-xs text-ink-soft">Click any code to see the sentence that supports it, the knowledge cards and rule versions used, and the evidence behind them.</p> : (
            <div className="mt-1.5 space-y-2 text-xs">
              <div><p className="mb-1 font-bold uppercase tracking-wider text-ink-soft">Supporting sentence</p><NoteWith note={m.note} sentence={code.sentence} /></div>
              <p className="text-ink"><b>Why:</b> {code.why}</p>
              <div>
                <p className="mb-1 font-bold uppercase tracking-wider text-ink-soft">Knowledge cards and versions</p>
                {code.cards.length ? <ul className="space-y-1">{code.cards.map((u) => <li key={u.key} className="rounded-lg border border-paper-line px-2 py-1 text-ink"><b>{u.title}</b> <Chip tone="indigo">{u.v}</Chip><br />{u.text}</li>)}</ul>
                  : <p className="text-bad">None. The generic AI uses no hospital or payer rules.</p>}
              </div>
              <div>
                <p className="mb-1 font-bold uppercase tracking-wider text-ink-soft">Source evidence</p>
                <ul className="max-h-[120px] space-y-0.5 overflow-y-auto text-ink-soft" tabIndex={0} aria-label="Source evidence">
                  {[...new Set([...code.cards.flatMap((u) => u.evidence), ...(code.flag?.evidence ?? [])])].slice(0, 8).map((e) => <li key={e}>• {e}</li>)}
                </ul>
              </div>
              {code.cards.length > 0 && <p className="rounded-lg bg-ok-soft px-2 py-1.5 font-semibold text-tint-teal-ink">The same audit trail can be reused as evidence in denial appeals.</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
