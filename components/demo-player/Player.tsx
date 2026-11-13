"use client";
/**
 * The public demo player, played like the /demo walkthrough: each step opens with a title card,
 * then live screens where a cursor clicks, types or points while a subtitle streams. One clock
 * drives everything (see ./clock), so pausing freezes it all and seeking lands mid-moment. The
 * screens are live, not screenshots: pause anywhere and use them. "Skip to Step N" jumps to the
 * key step; #step-N links open a step.
 *
 * Used by /procurement-demo and /revenue-gtm-demo; each brings its own timeline and screens.
 */
import Link from "next/link";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { ACT, CHIP_MS, plan, titlePlan, type Action, type Beat, type PlayerStep, type Scene } from "@/lib/demos/player";
import { reportDemo } from "@/lib/client/track";
import { tour } from "@/lib/theme";
import { Clock, Stream, cx, reveal, useNow, useReducedMotion } from "./clock";

const SPEEDS = [1, 1.5, 2];
const TICK = 50;
const EASE = "cubic-bezier(.3,.7,.2,1)";
const VERB: Record<Action, [string, string]> = { click: ["👆", "Click"], type: ["⌨️", "Type"], point: ["👀", "Look"], spotlight: ["✨", "Notice"] };
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const hashOf = (step: number) => `step-${step}`;
/** A step numbered 0 is an intro before Step 1: it is labelled "Intro" and not counted as a step. */
const stepLabel = (n: number) => (n === 0 ? "Intro" : `Step ${n}`);
const numbered = (steps: PlayerStep[]) => steps.filter((s) => s.n > 0).length;

/** What a screen can ask the player to do. */
export interface Controls {
  /** Play from a scene, or show it paused. */
  playScene: (id: string) => void;
  showScene: (id: string) => void;
  playStep: (n: number) => void;
  pause: () => void;
  playing: boolean;
  beatIndex: number;
}

export interface PlayerProps<S extends Scene> {
  /** The header title, after the logo. */
  title: ReactNode;
  /** One line under the header, and the end card's headline. */
  tagline: string;
  steps: PlayerStep[];
  beats: Beat<S>[];
  /** The step "Skip to Step N" goes to; it is highlighted in the step list. */
  keyStep: number;
  /** The cover's skip button, e.g. "Skip to Step 6: RFx & negotiation". */
  skipLabel: string;
  cover: { emoji: string; title: string; text: string };
  endNote: string;
  /** Extra buttons on the end card, before Replay. */
  endActions?: (ctl: Controls) => ReactNode;
  /** Steps whose screen fills the stage instead of sitting centred in it. */
  fullStep?: (step: number) => boolean;
  /** Shown in the header before "Skip to Step N". */
  headerExtra?: ReactNode;
  renderScreen: (scene: S, step: number, ctl: Controls) => ReactNode;
  /** No keyboard shortcuts while a drawer or dialog is open. */
  keysOff?: boolean;
  /** Drawers and dialogs, inside the clock. */
  children?: ReactNode;
}

export function Player<S extends Scene>(p: PlayerProps<S>) {
  const all = p.beats;
  const starts = useMemo(() => all.reduce<number[]>((a, b, k) => (a.push(k ? a[k - 1] + all[k - 1].ms : 0), a), []), [all]);
  const total = starts[all.length - 1] + all[all.length - 1].ms;
  const last = all.length - 1;
  const firstOf = (step: number) => all.findIndex((b) => b.step === step);
  const sceneAt = (id: string) => all.findIndex((b) => b.kind === "scene" && b.scene.id === id);

  const [pos, setPos] = useState({ i: 0, t: 0 });
  const { i, t } = pos;
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [speed, setSpeed] = useState(1);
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
  const skip = () => playFrom(firstOf(p.keyStep));
  const ctl: Controls = {
    playScene: (id) => playFrom(sceneAt(id)),
    showScene: (id) => { go(sceneAt(id)); setPlaying(false); },
    playStep: (n) => playFrom(firstOf(n)),
    pause: () => setPlaying(false),
    playing, beatIndex: i,
  };

  // The clock: while playing, time moves on and carries into the next moment; it stops at the end.
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now();
    const iv = setInterval(() => {
      const nowMs = performance.now();
      const dt = (nowMs - prev) * speed;
      prev = nowMs;
      setPos((q) => {
        let { i: k, t: x } = q;
        x += dt;
        while (k < last && x >= all[k].ms) { x -= all[k].ms; k++; }
        return { i: k, t: Math.min(x, all[k].ms) };
      });
    }, TICK);
    return () => clearInterval(iv);
  }, [playing, speed, all, last]);
  useEffect(() => { if (playing && i === last && t >= beat.ms) setPlaying(false); }, [playing, i, t, last, beat.ms]);

  // #step-N opens that step; the address follows the step while it plays.
  useEffect(() => {
    const open = () => {
      const n = Number(location.hash.match(/^#step-(\d)$/)?.[1]);
      if (p.steps.some((s) => s.n === n)) playFrom(firstOf(n));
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

  // Tell the visit beacon where the viewer is, so the admin page can show the steps watched and for how long.
  useEffect(() => {
    const s = p.steps.find((x) => x.n === beat.step);
    reportDemo({ step: started ? beat.step : null, title: started && s ? `${stepLabel(s.n)} · ${s.title}` : "", total: p.steps.length, playing: started && playing, done: started && beat.kind === "end" });
  }, [started, playing, beat.step, beat.kind, p.steps]);
  useEffect(() => () => reportDemo(null), []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (p.keysOff || el.closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === " " && !el.closest("button, a, summary, [role=tab], [role=radio], [role=slider]")) { e.preventDefault(); toggle(); }
      if (el.closest("[role=tab], [role=radio], [role=tablist], [role=radiogroup]")) return;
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
            <h1 className="min-w-0 flex-1 truncate font-serif text-base font-semibold text-ink sm:text-lg">{p.title}</h1>
            {p.headerExtra}
            <button onClick={skip} className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-glow px-3 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep sm:px-4">
              <span aria-hidden>⏭</span> Skip to Step {p.keyStep}
            </button>
            <Link href="/" prefetch={false} className="hidden min-h-[36px] shrink-0 items-center rounded-full border border-brand/30 bg-white px-4 text-sm font-semibold text-brand-deep hover:bg-brand-soft sm:inline-flex">Open the app</Link>
          </div>
          <p className="font-serif text-[15px] font-semibold leading-snug text-brand-deep sm:text-xl">{p.tagline}</p>
        </header>

        <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-2 px-3 pb-2 pt-2 sm:px-4 lg:flex-row lg:gap-3">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-paper-line bg-white shadow-lift">
            <Stage beat={beat} beatIndex={i} playing={playing} started={started} reduced={reduced} total={total} steps={p.steps} full={p.fullStep?.(beat.step) ?? false}
              screen={beat.kind === "scene" ? p.renderScreen(beat.scene as S, beat.step, ctl) : null}
              cover={<Cover {...p.cover} skipLabel={p.skipLabel} onStart={() => playFrom(0)} onSkip={skip} total={total} count={numbered(p.steps)} />}
              end={<EndCard tagline={p.tagline} note={p.endNote} onReplay={() => playFrom(0)}>{p.endActions?.(ctl)}</EndCard>} />
            <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-paper-line px-3 py-1.5 sm:flex-nowrap sm:gap-2" role="group" aria-label="Playback">
              <button onClick={() => go(t > 1500 ? i : i - 1)} aria-label="Previous moment" title="Previous (←)" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink hover:bg-paper"><Icon name="prev" className="h-4 w-4" /></button>
              <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause (Space)" : "Play (Space)"} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-white shadow-lift hover:bg-brand-deep"><Icon name={playing ? "pause" : "play"} className="h-4 w-4" /></button>
              <button onClick={() => go(i + 1)} aria-label="Next moment" title="Next (→)" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink hover:bg-paper"><Icon name="next" className="h-4 w-4" /></button>
              <Seek now={now} total={total} marks={p.steps.map((s) => starts[firstOf(s.n)])} onSeek={seek} />
              <span className="ml-auto shrink-0 text-xs tabular-nums text-ink-soft sm:ml-0">{fmt(now)} / {fmt(total)}</span>
              <button onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed}×, change`} className="min-h-[36px] shrink-0 rounded-lg px-2 text-sm font-semibold text-ink hover:bg-paper">{speed}×</button>
            </div>
          </div>

          {/* Steps: a column beside the stage on wide screens, a row of icons under it on phones. */}
          <nav aria-label="Steps" className="shrink-0 lg:w-56">
            <ol className="flex justify-between gap-1 lg:flex-col lg:justify-start lg:gap-1.5">
              {p.steps.map((s) => {
                const on = started && beat.step === s.n && beat.kind !== "end";
                return (
                  <li key={s.n}>
                    <button onClick={() => playFrom(firstOf(s.n))} aria-current={on ? "step" : undefined} title={`${stepLabel(s.n)} · ${s.title}`}
                      className={cx("relative flex items-center gap-2 rounded-xl border p-1.5 text-left text-sm transition-colors lg:w-full lg:px-2.5 lg:py-1.5", on ? "border-brand bg-brand text-white shadow-lift" : s.n === p.keyStep ? "border-glow/50 bg-glow-soft text-ink hover:border-glow" : "border-paper-line bg-white text-ink hover:border-brand/40")}>
                      {/* The button's name is the full step title; what shows is short (an icon on phones). */}
                      <span className="sr-only">{stepLabel(s.n)} · {s.title}</span>
                      <span aria-hidden className="grid h-7 w-7 place-items-center text-lg">{s.emoji}</span>
                      <span aria-hidden className="hidden min-w-0 lg:block">
                        <span className={cx("block text-[10px] font-semibold uppercase tracking-wide", on ? "text-white/80" : s.n === p.keyStep ? "text-ink" : "text-ink-soft")}>{stepLabel(s.n)}{s.n === p.keyStep && " · key"}</span>
                        <span className="block truncate text-[13px] font-medium leading-tight">{s.short}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </div>
        {p.children}
      </div>
    </Clock.Provider>
  );
}

// ------------------------------------------------------------------ the stage
interface StageProps {
  beat: Beat; beatIndex: number; playing: boolean; started: boolean; reduced: boolean; total: number; steps: PlayerStep[]; full: boolean;
  screen: ReactNode; cover: ReactNode; end: ReactNode;
}

function Stage(p: StageProps) {
  const { beat } = p;
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const scene = beat.kind === "scene" ? beat.scene : null;
  return (
    <div className={cx("relative min-h-0 flex-1 overflow-hidden bg-paper", !p.playing && "[&_*]:[animation-play-state:paused]")}>
      {scene && (
        <div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain">
          {/* overflow-clip: the cursor and highlight boxes never make the stage itself scroll. */}
          <div ref={content} className={cx("relative overflow-clip p-3 sm:p-4", p.full ? "h-full" : "flex min-h-full flex-col justify-center pb-20 sm:pb-20 lg:px-8")}>
            {p.screen}
            <Overlay scene={scene} beatIndex={p.beatIndex} content={content} scroller={scroller} reduced={p.reduced} />
          </div>
        </div>
      )}
      {beat.kind === "title" && <TitleCard key={`t${p.beatIndex}`} step={p.steps.find((x) => x.n === beat.step)!} of={numbered(p.steps)} />}
      {beat.kind === "end" && p.end}
      {!p.started && p.cover}
    </div>
  );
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

function Overlay({ scene, beatIndex, content, scroller, reduced }: { scene: Scene; beatIndex: number; content: RefObject<HTMLDivElement>; scroller: RefObject<HTMLDivElement>; reduced: boolean }) {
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
  const [q, setQ] = useState(reduced ? { x, y } : { x: x + 80, y: y + 120 });
  useEffect(() => { const f = requestAnimationFrame(() => setQ({ x, y })); return () => cancelAnimationFrame(f); }, [x, y]);
  return (
    <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" className="pointer-events-none absolute z-30 drop-shadow-md" style={{ left: q.x, top: q.y, transform: pressed ? "scale(0.85)" : "none", transition: reduced ? "none" : `left 800ms ${EASE}, top 800ms ${EASE}, transform 150ms` }}>
      <path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#171A35" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** The narration, on the screen itself: at the bottom, or at the top when the action is low down. */
function Subtitle({ scene, top, scroller }: { scene: Scene; top: boolean; scroller: RefObject<HTMLDivElement> }) {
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
function TitleCard({ step: s, of }: { step: PlayerStep; of: number }) {
  const { at, chips } = titlePlan(s);
  const now = useNow();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-hidden px-6 text-center text-white animate-demo-fade" style={{ backgroundImage: tour[s.n] }}>
      <p className="text-xs font-bold uppercase tracking-widest text-white/85">{s.n === 0 ? "Before we start" : `Step ${s.n} of ${of}`}</p>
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

function EndCard({ tagline, note, onReplay, children }: { tagline: string; note: string; onReplay: () => void; children?: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center text-white animate-demo-fade" style={{ backgroundImage: tour[0] }}>
      <div aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-white text-4xl shadow-lift ring-8 ring-white/25 animate-tour-pop sm:h-20 sm:w-20 sm:text-5xl">🧠</div>
      <h2 className="max-w-3xl font-serif text-2xl font-semibold leading-tight sm:text-4xl"><Stream text={tagline} at={plan([tagline]).at[0]} /></h2>
      <div className="flex flex-wrap justify-center gap-2">
        {children}
        <button onClick={onReplay} className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-5 text-sm font-semibold text-white hover:bg-white/30">↺ Replay</button>
        <Link href="/demo" prefetch={false} className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-5 text-sm font-semibold text-white hover:bg-white/30">Full product walkthrough →</Link>
      </div>
      <p className="max-w-xl text-xs text-white/80">{note}</p>
    </div>
  );
}

function Cover({ emoji, title, text, skipLabel, onStart, onSkip, total, count }: { emoji: string; title: string; text: string; skipLabel: string; onStart: () => void; onSkip: () => void; total: number; count: number }) {
  return (
    <div className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-3">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 text-center shadow-lift sm:p-6">
        <div aria-hidden className="mx-auto mb-2 grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-3xl">{emoji}</div>
        <h2 className="font-serif text-xl font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{text}</p>
        <div className="mt-4 flex flex-col gap-2">
          <button onClick={onStart} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-base font-semibold text-white shadow-lift hover:bg-brand-deep"><Icon name="play" className="h-4 w-4" /> Start Demo</button>
          <button onClick={onSkip} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-glow/40 bg-glow-soft px-4 text-sm font-semibold text-brand-deep hover:border-glow">⏭ {skipLabel}</button>
        </div>
        <p className="mt-3 text-xs text-ink-soft">About {Math.max(1, Math.round(total / 60_000))} minutes · {count} steps · all data synthetic · no sign-in</p>
      </div>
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

export function Icon({ name, className }: { name: "play" | "pause" | "prev" | "next"; className?: string }) {
  const d = { play: "M7 4.5v15l12-7.5z", pause: "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z", prev: "M6 5h2.5v14H6zM20 5v14L9.5 12z", next: "M15.5 5H18v14h-2.5zM4 5v14l10.5-7z" }[name];
  return <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor"><path d={d} /></svg>;
}
