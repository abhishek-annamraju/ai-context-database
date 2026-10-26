"use client";
/**
 * /procurement-demo: the AI Context Database for a procurement team, played like the /demo
 * walkthrough (see components/demo-player). The app's eight steps in procurement terms, with
 * Step 6 at the heart of it: the same request drafted by a generic assistant and with company
 * knowledge, side by side.
 *
 * The screens are live, so a visitor can stop anywhere: click an example or type a request to
 * draft it, or open any citation to read the passage it came from.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Player } from "@/components/demo-player/Player";
import { cx, useNow } from "@/components/demo-player/clock";
import { docOf, type DocId } from "@/lib/procurement/acme";
import { compose } from "@/lib/procurement/draft";
import { buildKB, type KB, type Texts } from "@/lib/procurement/kb";
import type { Flow } from "@/lib/procurement/request";
import { DRAFT_STEP, END_LINE, EXAMPLES, P_STEPS, beats as makeBeats } from "@/lib/procurement/script";
import { ExtractScreen, HealthScreen, LaunchScreen, LearnScreen, ModelScreen, NeedsScreen, SourcesScreen } from "./Screens";
import { Workbench } from "./Workbench";

export function ProcurementDemo({ texts }: { texts: Texts }) {
  const kb = useMemo(() => buildKB(texts), [texts]);
  const [req, setReq] = useState<Record<Flow, string>>({ rfq: EXAMPLES.rfq[0].text, neg: EXAMPLES.neg[0].text });
  const out = useMemo(() => ({ rfq: compose("rfq", req.rfq, kb), neg: compose("neg", req.neg, kb) }), [req, kb]);
  const beats = useMemo(() => makeBeats(out), [out]);
  const [source, setSource] = useState<{ doc: DocId; facts: string[] } | null>(null);
  return (
    <Player
      title={<>AI Context Database <span className="font-sans text-sm font-normal text-ink-soft">· procurement demo</span></>}
      tagline={END_LINE} steps={P_STEPS} beats={beats} keyStep={DRAFT_STEP} skipLabel="Skip to Step 6: RFx & negotiation"
      cover={{ emoji: "🏭", title: "Acme Foods Pvt Ltd", text: "A fictional mid-size Indian food manufacturer, with 11 sample documents: annual plan, policies, past RFQs, contracts, scorecards, prices and invoices." }}
      endNote="Acme Foods and its suppliers are fictional, and every document is synthetic. Drafts are put together in your browser from those documents."
      endActions={(ctl) => <button onClick={() => ctl.showScene("rfq-type")} className="inline-flex min-h-[40px] items-center rounded-full bg-white px-5 text-sm font-bold text-brand-deep shadow-lift hover:bg-brand-soft">✍️ Try your own request</button>}
      fullStep={(n) => n === DRAFT_STEP} keysOff={!!source}
      renderScreen={(scene, step, ctl) => {
        const onCite = (doc: DocId, facts: string[]) => { ctl.pause(); setSource({ doc, facts }); };
        switch (step) {
          case 1: return <NeedsScreen scene={scene.id} onCite={onCite} />;
          case 2: return <ModelScreen scene={scene.id} kb={kb} />;
          case 3: return <SourcesScreen scene={scene.id} kb={kb} onSource={onCite} />;
          case 4: return <ExtractScreen scene={scene.id} kb={kb} onSource={onCite} onScene={(id) => ctl.playScene(id)} />;
          case 5: return <HealthScreen scene={scene.id} kb={kb} onCite={onCite} />;
          // A new request (an example, or typed by hand) is drafted straight away.
          case 6: return <Workbench out={out} scene={scene} kb={kb} onFlow={(f) => ctl.playScene(`${f}-type`)} onRun={(f, text) => { setReq((r) => ({ ...r, [f]: text })); ctl.playScene(`${f}-draft`); }} onPause={ctl.pause} onCite={onCite} />;
          case 7: return <LearnScreen scene={scene.id} onCite={onCite} />;
          default: return <Launch kb={kb} out={out} />;
        }
      }}>
      {source && <SourceDrawer kb={kb} doc={source.doc} facts={source.facts} onClose={() => setSource(null)} />}
    </Player>
  );
}

/** Step 8 counts up on the clock. */
function Launch(p: Omit<Parameters<typeof LaunchScreen>[0], "now">) {
  return <LaunchScreen {...p} now={useNow()} />;
}

// ------------------------------------------------------------------ sources
function SourceDrawer({ kb, doc, facts, onClose }: { kb: KB; doc: DocId; facts: string[]; onClose: () => void }) {
  const d = docOf(doc);
  const text = kb.texts[doc];
  const spans = facts.map((id) => kb.byId.get(id)!).filter(Boolean).sort((a, b) => a.span.start - b.span.start);
  const close = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLElement>(null);
  useEffect(() => {
    close.current?.focus();
    first.current?.scrollIntoView({ block: "center" });
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  const parts: React.ReactNode[] = [];
  let at = 0;
  spans.forEach((f, k) => {
    if (f.span.start < at) return;
    parts.push(text.slice(at, f.span.start));
    parts.push(<mark key={f.id} ref={k === 0 ? first : undefined} className="rounded bg-tint-amber-soft px-0.5 text-ink ring-1 ring-tint-amber-line">{text.slice(f.span.start, f.span.end)}</mark>);
    at = f.span.end;
  });
  parts.push(text.slice(at));
  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-ink/40" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={`Source: ${d.title}`} onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-xl flex-col bg-white shadow-lift animate-tour-rise">
        <header className="flex items-start gap-3 border-b border-paper-line p-4">
          <span aria-hidden className="text-2xl">{d.icon}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-glow">Source · {d.kind}</p>
            <h2 className="font-serif text-lg font-semibold text-ink">{d.title}</h2>
            <p className="font-mono text-[11px] text-ink-soft">content/procurement/acme-foods/{d.file}</p>
          </div>
          <button ref={close} onClick={onClose} aria-label="Close source" className="grid h-9 w-9 place-items-center rounded-lg text-xl text-ink-soft hover:bg-paper">×</button>
        </header>
        {spans.length > 0 && (
          <ul className="flex flex-col gap-1 border-b border-paper-line bg-paper px-4 py-2.5" aria-label="What it learned here">
            {spans.map((f) => <li key={f.id} className="text-xs text-ink"><span aria-hidden className="text-ok">● </span>{f.label}</li>)}
          </ul>
        )}
        <pre className={cx("min-h-0 flex-1 overflow-auto whitespace-pre-wrap p-4 text-[12.5px] leading-relaxed text-ink", d.kind === "CSV" ? "font-mono text-[11.5px] [white-space:pre]" : "font-sans")}>{parts}</pre>
      </aside>
    </div>
  );
}
