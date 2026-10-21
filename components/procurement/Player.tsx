"use client";
/**
 * /procurement-demo: the AI Context Database for a procurement team, played like the /demo
 * walkthrough. The app's eight steps in procurement terms, with Step 6 at the heart of it: the
 * same request drafted by a generic assistant and with company knowledge, side by side.
 *
 * One clock drives everything (see ./clock). The screens are live, not screenshots, so a visitor
 * can stop anywhere: click an example or type a request to draft it, or open any citation to
 * read the passage it came from. "Skip to Step 6" goes straight to the comparison.
 */
import Link from "next/link";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { docOf, type DocId } from "@/lib/procurement/acme";
import { compose } from "@/lib/procurement/draft";
import { buildKB, type KB, type Texts } from "@/lib/procurement/kb";
import type { Flow } from "@/lib/procurement/request";
import { ACT, CHIP_MS, DRAFT_STEP, END_LINE, EXAMPLES, P_STEPS, beats as makeBeats, plan, titlePlan, type Action, type PScene, type SceneId } from "@/lib/procurement/script";
import { tour } from "@/lib/theme";
import { Clock, Stream, cx, reveal, useNow, useReducedMotion } from "./clock";
import { ExtractScreen, HealthScreen, LaunchScreen, LearnScreen, ModelScreen, NeedsScreen, SourcesScreen } from "./Screens";
import { Workbench } from "./Workbench";

const SPEEDS = [1, 1.5, 2];
const TICK = 50;
const EASE = "cubic-bezier(.3,.7,.2,1)";
const VERB: Record<Action, [string, string]> = { click: ["👆", "Click"], type: ["⌨️", "Type"], point: ["👀", "Look"], spotlight: ["✨", "Notice"] };
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const hashOf = (step: number) => `step-${step}`;

export function ProcurementDemo({ texts }: { texts: Texts }) {
  const kb = useMemo(() => buildKB(texts), [texts]);
  const [req, setReq] = useState<Record<Flow, string>>({ rfq: EXAMPLES.rfq[0].text, neg: EXAMPLES.neg[0].text });
  const out = useMemo(() => ({ rfq: compose("rfq", req.rfq, kb), neg: compose("neg", req.neg, kb) }), [req, kb]);
  const all = useMemo(() => makeBeats(out), [out]);
  const starts = useMemo(() => all.reduce<number[]>((a, b, k) => (a.push(k ? a[k - 1] + all[k - 1].ms : 0), a), []), [all]);
  const total = starts[all.length - 1] + all[all.length - 1].ms;
  const last = all.length - 1;
  const firstOf = (step: number) => all.findIndex((b) => b.step === step);
  const sceneAt = (id: SceneId) => all.findIndex((b) => b.kind === "scene" && b.scene.id === id);

  const [pos, setPos] = useState({ i: 0, t: 0 });
  const { i, t } = pos;
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [source, setSource] = useState<{ doc: DocId; facts: string[] } | null>(null);
  const reduced = useReducedMotion();
  const beat = all[Math.min(i, last)];
  const now = starts[Math.min(i, last)] + t;

  const go = (n: number) => { setPos({ i: Math.max(0, Math.min(last, n)), t: 0 }); setStarted(true); };
  const playFrom = (n: number) => { go(n); setPlaying(true); };
  const seek = (ms: number) => {
    const at = Math.max(0, Math.min(total - 1, ms));
    let k = 0;
    while (k < last && starts[k + 1] <= at) k++;
    setPos({ i: k, t: at - starts[k] });
    setStarted(true);
  };
  const play = () => { if (i === last && t >= beat.ms) setPos({ i: 0, t: 0 }); setStarted(true); setPlaying(true); };
  const toggle = () => (playing ? setPlaying(false) : play());
  const skip = () => playFrom(firstOf(DRAFT_STEP));
  // A new request (an example, or typed by hand) is drafted straight away.
  const run = (flow: Flow, text: string) => { setReq((r) => ({ ...r, [flow]: text })); playFrom(sceneAt(`${flow}-draft`)); };
  const openSource = (doc: DocId, facts: string[]) => { setPlaying(false); setSource({ doc, facts }); };

  // The clock: while playing, time moves on and carries into the next moment; it stops at the end.
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now();
    const iv = setInterval(() => {
      const nowMs = performance.now();
      const dt = (nowMs - prev) * speed;
      prev = nowMs;
      setPos((p) => {
        let { i: k, t: x } = p;
        x += dt;
        while (k < last && x >= all[k].ms) { x -= all[k].ms; k++; }
        return { i: k, t: Math.min(x, all[k].ms) };
      });
    }, TICK);
    return () => clearInterval(iv);
  }, [playing, speed, all, last]);
  useEffect(() => { if (playing && i === last && t >= beat.ms) setPlaying(false); }, [playing, i, t, last, beat.ms]);

  // #step-6 opens that step; the address follows the step while it plays.
  useEffect(() => {
    const open = () => {
      const n = Number(location.hash.match(/^#step-(\d)$/)?.[1]);
      if (n >= 1 && n <= P_STEPS.length) playFrom(firstOf(n));
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!started) return;
    const h = `#${hashOf(beat.step)}`;
    if (location.hash !== h) history.replaceState(null, "", h);
  }, [beat.step, started]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (source || el.closest("input, textarea, select")) return;
      if (e.key === " " && !el.closest("button, a")) { e.preventDefault(); toggle(); }
      if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(t > 1500 ? i : i - 1); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  return (
    <Clock.Provider value={{ t, reduced }}>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-hero">
        <header className="mx-auto flex w-full max-w-7xl shrink-0 flex-col gap-1 px-3 pt-2.5 sm:px-4">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/logo.svg" alt="" width={28} height={28} className="h-7 w-7" />
            <h1 className="min-w-0 flex-1 truncate font-serif text-base font-semibold text-ink sm:text-lg">AI Context Database <span className="font-sans text-sm font-normal text-ink-soft">· procurement demo</span></h1>
            <button onClick={skip} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-glow px-3 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep sm:px-4">
              <span aria-hidden>⏭</span> Skip to Step 6
            </button>
            <Link href="/" className="hidden min-h-[36px] shrink-0 items-center rounded-full border border-brand/30 bg-white px-4 text-sm font-semibold text-brand-deep hover:bg-brand-soft sm:inline-flex">Open the app</Link>
          </div>
          <p className="font-serif text-[15px] font-semibold leading-snug text-brand-deep sm:text-xl">{END_LINE}</p>
        </header>

        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-2 px-3 pb-2 pt-2 sm:px-4 lg:flex-row lg:gap-3">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-paper-line bg-white shadow-lift">
            <Stage beat={beat} beatIndex={i} playing={playing} started={started} reduced={reduced} kb={kb} out={out}
              onStart={() => playFrom(0)} onSkip={skip} onReplay={() => playFrom(0)} onTry={() => { go(sceneAt("rfq-type")); setPlaying(false); }} onScene={(id) => playFrom(sceneAt(id))} total={total}
              onFlow={(f) => playFrom(sceneAt(`${f}-type`))} onRun={run} onPause={() => setPlaying(false)} onCite={openSource} />
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-paper-line px-3 py-1.5 sm:flex-nowrap sm:gap-2" role="group" aria-label="Playback">
              <button onClick={() => go(t > 1500 ? i : i - 1)} aria-label="Previous moment" title="Previous (←)" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink hover:bg-paper"><Icon name="prev" className="h-4 w-4" /></button>
              <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause (Space)" : "Play (Space)"} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lift hover:bg-brand-deep"><Icon name={playing ? "pause" : "play"} className="h-4 w-4" /></button>
              <button onClick={() => go(i + 1)} aria-label="Next moment" title="Next (→)" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink hover:bg-paper"><Icon name="next" className="h-4 w-4" /></button>
              <Seek now={now} total={total} marks={P_STEPS.map((s) => starts[firstOf(s.n)])} onSeek={seek} />
              <span className="ml-auto shrink-0 text-xs tabular-nums text-ink-soft sm:ml-0">{fmt(now)} / {fmt(total)}</span>
              <button onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed}×, change`} className="min-h-[36px] shrink-0 rounded-lg px-2 text-sm font-semibold text-ink hover:bg-paper">{speed}×</button>
            </div>
          </div>

          {/* Steps: a column beside the stage on wide screens, a row of icons under it on phones. */}
          <nav aria-label="Steps" className="shrink-0 lg:w-56">
            <ol className="flex justify-between gap-1 lg:flex-col lg:justify-start lg:gap-1.5">
              {P_STEPS.map((s) => {
                const on = started && beat.step === s.n && beat.kind !== "end";
                return (
                  <li key={s.n}>
                    <button onClick={() => playFrom(firstOf(s.n))} aria-current={on ? "step" : undefined} aria-label={`Step ${s.n} · ${s.title}`} title={`Step ${s.n} · ${s.title}`}
                      className={cx("relative flex items-center gap-2 rounded-xl border p-1.5 text-left text-sm transition-colors lg:w-full lg:px-2.5 lg:py-1.5", on ? "border-brand bg-brand text-white shadow-lift" : s.n === DRAFT_STEP ? "border-glow/50 bg-glow-soft text-ink hover:border-glow" : "border-paper-line bg-white text-ink hover:border-brand/40")}>
                      <span aria-hidden className="grid h-7 w-7 place-items-center text-lg">{s.emoji}</span>
                      <span className="hidden min-w-0 lg:block">
                        <span className={cx("block text-[10px] font-semibold uppercase tracking-wide", on ? "text-white/80" : "text-ink-soft")}>Step {s.n}{s.n === DRAFT_STEP && " · key"}</span>
                        <span className="block truncate text-[13px] font-medium leading-tight">{s.short}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
        {source && <SourceDrawer kb={kb} doc={source.doc} facts={source.facts} onClose={() => setSource(null)} />}
      </div>
    </Clock.Provider>
  );
}

// ------------------------------------------------------------------ the stage
interface StageProps {
  beat: ReturnType<typeof makeBeats>[number]; beatIndex: number; playing: boolean; started: boolean; reduced: boolean; kb: KB; out: Parameters<typeof LaunchScreen>[0]["out"];
  onStart: () => void; onSkip: () => void; onReplay: () => void; onTry: () => void; onScene: (id: SceneId) => void; total: number;
  onFlow: (f: Flow) => void; onRun: (f: Flow, text: string) => void; onPause: () => void; onCite: (doc: DocId, facts: string[]) => void;
}

function Stage(p: StageProps) {
  const { beat } = p;
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const scene = beat.kind === "scene" ? beat.scene : null;
  const full = beat.step === DRAFT_STEP;
  return (
    <div className={cx("relative min-h-0 flex-1 overflow-hidden bg-paper", !p.playing && "[&_*]:[animation-play-state:paused]")}>
      {scene && (
        <div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain">
          <div ref={content} className={cx("relative p-3 sm:p-4", full ? "h-full" : "flex min-h-full flex-col justify-center pb-20 sm:pb-20 lg:px-8")}>
            <Screen scene={scene} step={beat.step} {...p} />
            <Overlay scene={scene} beatIndex={p.beatIndex} content={content} scroller={scroller} reduced={p.reduced} />
          </div>
        </div>
      )}
      {beat.kind === "title" && <TitleCard key={`t${p.beatIndex}`} step={beat.step} />}
      {beat.kind === "end" && <EndCard onReplay={p.onReplay} onTry={p.onTry} />}
      {!p.started && <Cover onStart={p.onStart} onSkip={p.onSkip} total={p.total} />}
    </div>
  );
}

function Screen({ scene, step, kb, out, onFlow, onRun, onPause, onCite, onScene }: StageProps & { scene: PScene; step: number }) {
  const now = useNow();
  switch (step) {
    case 1: return <NeedsScreen scene={scene.id} onCite={onCite} />;
    case 2: return <ModelScreen scene={scene.id} kb={kb} />;
    case 3: return <SourcesScreen scene={scene.id} kb={kb} onSource={onCite} />;
    case 4: return <ExtractScreen scene={scene.id} kb={kb} onSource={onCite} onScene={onScene} />;
    case 5: return <HealthScreen scene={scene.id} kb={kb} onCite={onCite} />;
    case 6: return <Workbench out={out} scene={scene} kb={kb} onFlow={onFlow} onRun={onRun} onPause={onPause} onCite={onCite} />;
    case 7: return <LearnScreen scene={scene.id} onCite={onCite} />;
    default: return <LaunchScreen kb={kb} out={out} now={now} />;
  }
}

interface Box { x: number; y: number; w: number; h: number; low: boolean }
/** Where the moment's target sits inside the stage content, measured live as the screen changes. */
function useCue(content: RefObject<HTMLDivElement>, scroller: RefObject<HTMLDivElement>, cue: string | undefined, beatIndex: number, tick: number, reduced: boolean) {
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState(0);
  // Measure again when the window resizes or anything in the stage scrolls (a document scrolled to its passage, say).
  useEffect(() => {
    const on = () => setSize((n) => n + 1);
    const s = scroller.current;
    window.addEventListener("resize", on);
    s?.addEventListener("scroll", on, { capture: true, passive: true });
    return () => { window.removeEventListener("resize", on); s?.removeEventListener("scroll", on, { capture: true }); };
  }, [scroller]);
  useLayoutEffect(() => {
    const c = content.current, s = scroller.current;
    const el = cue && c ? c.querySelector<HTMLElement>(`[data-cue="${cue}"]`) : null;
    if (!el || !c || !s) { setBox(null); return; }
    const r = el.getBoundingClientRect(), b = c.getBoundingClientRect(), v = s.getBoundingClientRect();
    const next = { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height, low: r.top + r.height / 2 - v.top > v.height * 0.55 };
    setBox((o) => (o && Math.abs(o.x - next.x) < 1 && Math.abs(o.y - next.y) < 1 && Math.abs(o.w - next.w) < 1 && Math.abs(o.h - next.h) < 1 && o.low === next.low ? o : next));
  }, [content, scroller, cue, beatIndex, tick, size]);
  // Bring the target into view as the moment starts.
  useEffect(() => {
    const el = cue ? content.current?.querySelector<HTMLElement>(`[data-cue="${cue}"]`) : null;
    el?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  }, [content, cue, beatIndex, reduced]);
  return box;
}

function Overlay({ scene, beatIndex, content, scroller, reduced }: { scene: PScene; beatIndex: number; content: RefObject<HTMLDivElement>; scroller: RefObject<HTMLDivElement>; reduced: boolean }) {
  const { t } = useContext(Clock);
  const box = useCue(content, scroller, scene.cue, beatIndex, Math.floor(t / 250), reduced);
  const acted = reduced || t >= ACT;
  const tip = box ? { x: scene.action === "type" || scene.cue?.startsWith("input-") ? box.x + Math.min(box.w * 0.1, 24) : box.x + box.w / 2, y: box.y + box.h / 2 } : null;
  const pad = 6;
  return (
    <>
      {box && scene.action === "spotlight" && acted && (
        <span aria-hidden className="pointer-events-none absolute z-20 rounded-2xl animate-demo-breathe" style={{ left: box.x - pad, top: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad, boxShadow: "0 0 0 3px rgba(99,102,241,.95), 0 0 0 9999px rgba(23,26,53,.42)", transition: reduced ? "none" : `all 600ms ${EASE}` }} />
      )}
      {box && (scene.action === "click" || scene.action === "point") && (
        <span aria-hidden className={cx("pointer-events-none absolute z-20 rounded-xl border-2 border-brand", scene.action === "point" && "border-dashed", acted ? "opacity-100" : "opacity-0")} style={{ left: box.x - 4, top: box.y - 4, width: box.w + 8, height: box.h + 8, transition: reduced ? "none" : `all 700ms ${EASE}, opacity 250ms` }} />
      )}
      {tip && scene.action !== "spotlight" && (
        <>
          {scene.action === "click" && acted && !reduced && <span key={beatIndex} aria-hidden className="pointer-events-none absolute z-30 h-12 w-12 rounded-full border-4 border-brand animate-demo-ripple" style={{ left: tip.x, top: tip.y }} />}
          <Cursor x={tip.x} y={tip.y} reduced={reduced} pressed={scene.action === "click" && acted && t < ACT + 250} />
        </>
      )}
      <Subtitle key={beatIndex} scene={scene} top={!!box?.low} scroller={scroller} />
    </>
  );
}

function Cursor({ x, y, reduced, pressed }: { x: number; y: number; reduced: boolean; pressed: boolean }) {
  // It glides from wherever it was, so moves read like a hand on a mouse.
  const [p, setP] = useState(reduced ? { x, y } : { x: x + 80, y: y + 120 });
  useEffect(() => { const f = requestAnimationFrame(() => setP({ x, y })); return () => cancelAnimationFrame(f); }, [x, y]);
  return (
    <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" className="pointer-events-none absolute z-30 drop-shadow-md" style={{ left: p.x, top: p.y, transform: pressed ? "scale(0.85)" : "none", transition: reduced ? "none" : `left 800ms ${EASE}, top 800ms ${EASE}, transform 150ms` }}>
      <path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#171A35" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** The narration, on the screen itself: at the bottom, or at the top when the action is low down. */
function Subtitle({ scene, top, scroller }: { scene: PScene; top: boolean; scroller: RefObject<HTMLDivElement> }) {
  // Pinned to the visible part of the stage, whatever the content's scroll.
  const [off, setOff] = useState(0);
  useEffect(() => {
    const s = scroller.current;
    if (!s) return;
    const on = () => setOff(s.scrollTop);
    on();
    s.addEventListener("scroll", on, { passive: true });
    return () => s.removeEventListener("scroll", on);
  }, [scroller]);
  const h = scroller.current?.clientHeight ?? 0;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-40 flex justify-center px-3" style={top || !h ? { top: off + 10 } : { top: off + h - 12, transform: "translateY(-100%)" }} aria-live="polite">
      <p className="flex max-w-[min(92%,44rem)] items-center gap-2 rounded-2xl bg-ink/85 px-3 py-2 text-[15px] font-medium leading-snug text-white shadow-lift backdrop-blur animate-tour-rise sm:text-lg">
        <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold"><span aria-hidden>{VERB[scene.action][0]}</span> {VERB[scene.action][1]}</span>
        <span className="min-w-0"><Stream text={scene.caption} /></span>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ cards
function TitleCard({ step }: { step: number }) {
  const s = P_STEPS[step - 1];
  const { at, chips } = titlePlan(s);
  const now = useNow();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-hidden px-6 text-center text-white animate-demo-fade" style={{ backgroundImage: tour[step] }}>
      <p className="text-xs font-bold uppercase tracking-widest text-white/85">Step {step} of {P_STEPS.length}</p>
      <div aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-white text-4xl shadow-lift ring-8 ring-white/25 animate-tour-pop sm:h-20 sm:w-20 sm:text-5xl">{s.emoji}</div>
      <p className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-widest" style={reveal(now, at[0])}><Stream text={s.badge} at={at[0]} /></p>
      <h2 className="max-w-3xl font-serif text-2xl font-semibold leading-tight sm:text-4xl"><Stream text={s.headline} at={at[1]} /></h2>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="What it does">
        {s.does.map((d, k) => <li key={d} className="rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold backdrop-blur sm:text-base" style={reveal(now, chips + k * CHIP_MS)}>{d}</li>)}
      </ul>
      <p className="text-sm font-semibold text-white/85">{s.title}</p>
    </div>
  );
}

function EndCard({ onReplay, onTry }: { onReplay: () => void; onTry: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center text-white animate-demo-fade" style={{ backgroundImage: tour[0] }}>
      <div aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-white text-4xl shadow-lift ring-8 ring-white/25 animate-tour-pop sm:h-20 sm:w-20 sm:text-5xl">🧠</div>
      <h2 className="max-w-3xl font-serif text-2xl font-semibold leading-tight sm:text-4xl"><Stream text={END_LINE} at={plan([END_LINE]).at[0]} /></h2>
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={onTry} className="inline-flex min-h-[40px] items-center rounded-full bg-white px-5 text-sm font-bold text-brand-deep shadow-lift hover:bg-brand-soft">✍️ Try your own request</button>
        <button onClick={onReplay} className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-5 text-sm font-semibold text-white hover:bg-white/30">↺ Replay</button>
        <Link href="/demo" className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-5 text-sm font-semibold text-white hover:bg-white/30">Full product walkthrough →</Link>
      </div>
      <p className="max-w-xl text-xs text-white/80">Acme Foods and its suppliers are fictional, and every document is synthetic. Drafts are put together in your browser from those documents.</p>
    </div>
  );
}

function Cover({ onStart, onSkip, total }: { onStart: () => void; onSkip: () => void; total: number }) {
  return (
    <div className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-3">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 text-center shadow-lift sm:p-6">
        <div aria-hidden className="mx-auto mb-2 grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-3xl">🏭</div>
        <h2 className="font-serif text-xl font-semibold text-ink">Acme Foods Pvt Ltd</h2>
        <p className="mt-1 text-sm text-ink-soft">A fictional mid-size Indian food manufacturer, with 11 sample documents: annual plan, policies, past RFQs, contracts, scorecards, prices and invoices.</p>
        <div className="mt-4 flex flex-col gap-2">
          <button onClick={onStart} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-base font-semibold text-white shadow-lift hover:bg-brand-deep"><Icon name="play" className="h-4 w-4" /> Start Demo</button>
          <button onClick={onSkip} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-glow/40 bg-glow-soft px-4 text-sm font-semibold text-glow hover:border-glow">⏭ Skip to Step 6: RFx &amp; negotiation</button>
        </div>
        <p className="mt-3 text-xs text-ink-soft">About {Math.max(1, Math.round(total / 60_000))} minutes · 8 steps · all data synthetic · no sign-in</p>
      </div>
    </div>
  );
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

// ------------------------------------------------------------------ controls
function Seek({ now, total, marks, onSeek }: { now: number; total: number; marks: number[]; onSeek: (ms: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const to = (x: number) => { const r = ref.current!.getBoundingClientRect(); onSeek(((x - r.left) / r.width) * total); };
  const pc = (now / total) * 100;
  return (
    <div ref={ref} role="slider" tabIndex={0} aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(total / 1000)} aria-valuenow={Math.round(now / 1000)} aria-valuetext={`${fmt(now)} of ${fmt(total)}`}
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); to(e.clientX); }}
      onPointerMove={(e) => { if (drag.current) to(e.clientX); }}
      onPointerUp={() => { drag.current = false; }}
      onKeyDown={(e) => { if (e.key === "Home") onSeek(0); if (e.key === "End") onSeek(total - 1); }}
      className="group relative order-last flex h-6 w-full cursor-pointer touch-none items-center sm:order-none sm:mx-1 sm:w-auto sm:flex-1">
      <span aria-hidden className="relative h-2 w-full overflow-hidden rounded-full bg-paper-line">
        <span className="absolute inset-y-0 left-0 bg-brand" style={{ width: `${pc}%` }} />
        {marks.slice(1).map((m) => <span key={m} className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${(m / total) * 100}%` }} />)}
      </span>
      <span aria-hidden className="absolute h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-brand shadow-lift transition-transform group-hover:scale-110" style={{ left: `${pc}%` }} />
    </div>
  );
}

function Icon({ name, className }: { name: "play" | "pause" | "prev" | "next"; className?: string }) {
  const d = { play: "M7 4.5v15l12-7.5z", pause: "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z", prev: "M6 5h2.5v14H6zM20 5v14L9.5 12z", next: "M15.5 5H18v14h-2.5zM4 5v14l10.5-7z" }[name];
  return <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor"><path d={d} /></svg>;
}
