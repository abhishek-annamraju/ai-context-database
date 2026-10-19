"use client";
/**
 * The /demo walkthrough player. It plays like a video: each chapter's tutorial card, then real
 * screenshots with a cursor that moves to what you'd click, ripples on clicks, types into
 * fields, spotlights and zooms; then the page's features and benefits. Play/pause, chapters, a
 * scrubber, speed, keyboard (Space, ←, →) and #step-N deep links, all on one screen.
 * Every line of text streams in word by word, like narration. Reduced motion shows each
 * moment's final state without movement.
 */
import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties } from "react";
import { CHAPTERS, SHOTS, WORD_MS, beats as makeBeats, chapterHash, chapterTitle, plan, stepOf, streamMs, summaryLines, titleLines, type Action, type Box, type Scene } from "@/lib/demo/script";
import { STEP_WHY } from "@/lib/stepWhy";
import { STEPS } from "@/lib/steps";
import { tour } from "@/lib/theme";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const SPEEDS = [1, 1.5, 2];
const EASE = "cubic-bezier(.3,.7,.2,1)";
const VERB: Record<Action, [string, string]> = { click: ["👆", "Click"], type: ["⌨️", "Type"], point: ["👀", "Look"], spotlight: ["✨", "Notice"], zoom: ["🔍", "Up close"] };
const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}`;
const pathOf = (c: number) => { const st = stepOf(CHAPTERS[c].key); return st ? `/steps/${st.slug}` : "/"; };

/** Playback speed and reduced motion, for everything that moves or streams. */
const Clock = createContext({ speed: 1, reduced: false });

/**
 * Text that streams in word by word, starting `at` ms into the moment. Every word holds its
 * place from the start (just transparent), so lines never reflow, and the whole text is always
 * there for screen readers.
 */
function Stream({ text, at = 0 }: { text: string; at?: number }) {
  const { speed, reduced } = useContext(Clock);
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const [n, setN] = useState(reduced ? words.length : 0);
  useEffect(() => {
    if (reduced) { setN(words.length); return; }
    setN(0);
    let k = 0;
    let iv: ReturnType<typeof setInterval> | undefined;
    const t = setTimeout(() => {
      setN((k = 1));
      iv = setInterval(() => { k += 1; setN(k); if (k >= words.length && iv) clearInterval(iv); }, WORD_MS / speed);
    }, at / speed);
    return () => { clearTimeout(t); if (iv) clearInterval(iv); };
    // Restart only when the text or its start changes, not when the speed does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, at, reduced, words.length]);
  return <>{words.map((w, k) => <span key={k} className="transition-opacity duration-[400ms]" style={{ opacity: k < n ? 1 : 0 }}>{w}{k < words.length - 1 ? " " : ""}</span>)}</>;
}

/** A box that appears when its streamed text starts. */
const appear = (at: number, speed: number): CSSProperties => ({ animationDelay: `${at / speed}ms` });

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    setR(m.matches);
    const on = () => setR(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return r;
}

export function Player() {
  const all = useMemo(makeBeats, []);
  const starts = useMemo(() => all.reduce<number[]>((a, b, k) => (a.push(k ? a[k - 1] + all[k - 1].ms : 0), a), []), [all]);
  const total = starts[all.length - 1];
  const firstOf = (c: number) => all.findIndex((b) => b.chapter === c);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const reduced = useReducedMotion();
  const beat = all[i];

  const go = (n: number) => { setI(Math.max(0, Math.min(all.length - 1, n))); setStarted(true); };
  // Pressing Play restarts the moment on screen, so its text streams in front of you, not behind the overlay.
  const [run, setRun] = useState(0);
  const play = () => { if (beat.kind === "end") setI(0); setStarted(true); setPlaying(true); setRun((r) => r + 1); };
  const toggle = () => (playing ? setPlaying(false) : play());

  // #step-5 opens that chapter; the address follows the chapter while it plays.
  useEffect(() => {
    const open = () => {
      const c = CHAPTERS.findIndex((ch) => chapterHash(ch.key) === location.hash.slice(1));
      if (c > 0) { setI(firstOf(c)); setStarted(true); }
    };
    open();
    // A link to another chapter on this page jumps there too.
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!started) return;
    const h = `#${chapterHash(CHAPTERS[beat.chapter].key)}`;
    if (location.hash !== h) history.replaceState(null, "", h);
  }, [beat.chapter, started]);

  useEffect(() => {
    if (!playing) return;
    if (beat.kind === "end") { setPlaying(false); return; }
    const t = setTimeout(() => setI((n) => Math.min(n + 1, all.length - 1)), beat.ms / speed);
    return () => clearTimeout(t);
  }, [playing, i, speed, beat, all.length]);

  // The next screens load ahead, so they never pop in half-drawn.
  useEffect(() => {
    for (const b of all.slice(i + 1, i + 4)) if (b.kind === "scene") { const im = new Image(); im.src = SHOTS[b.scene.shot].src; }
  }, [i, all]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select")) return;
      if (e.key === " " && !el.closest("button, a")) { e.preventDefault(); toggle(); }
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const shot = beat.kind === "scene" ? SHOTS[beat.scene.shot] : null;
  const url = shot ? shot.url : pathOf(beat.chapter);
  const doneTo = playing && beat.kind !== "end" ? starts[i] + beat.ms : starts[i];

  return (
    <Clock.Provider value={{ speed, reduced }}>
    {/* One screen, no page scroll: the stage takes whatever height is left and keeps its shape. */}
    <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-3 px-3 pb-3 pt-2 sm:px-4 lg:flex-row">
      {/* A browser window around the walkthrough. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-paper-line bg-white shadow-lift">
        <div className="flex shrink-0 items-center gap-2 border-b border-paper-line bg-paper px-3 py-1.5">
          <span aria-hidden className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-tint-rose-solid/70" /><span className="h-2.5 w-2.5 rounded-full bg-tint-amber-solid/70" /><span className="h-2.5 w-2.5 rounded-full bg-tint-teal-solid/70" /></span>
          <span className="min-w-0 flex-1 truncate rounded-md bg-white px-3 py-0.5 font-mono text-xs text-ink-soft" aria-label="Page shown">context-database{url}</span>
        </div>
        <div className="grid min-h-0 flex-1 place-items-center bg-paper-peri/60 [container-type:size]">
          {/* Screens keep their shape; cards fill the whole frame. */}
          <div className="relative overflow-hidden bg-paper [container-type:inline-size]" style={beat.kind === "scene" ? { width: "min(100cqw, 160cqh)", aspectRatio: "1440 / 900" } : { width: "100%", height: "100%" }}>
            {beat.kind === "scene" && <SceneView key={`scene${run}`} beat={i} scene={beat.scene} speed={speed} reduced={reduced} />}
            {beat.kind === "title" && <TitleCard key={`t${i}-${run}`} chapter={beat.chapter} />}
            {beat.kind === "summary" && <SummaryCard key={`s${i}-${run}`} chapter={beat.chapter} />}
            {beat.kind === "end" && <EndCard key={`e${run}`} onReplay={() => { setI(0); setPlaying(true); }} />}
            {!started && (
              <div className="absolute inset-0 grid place-items-center bg-ink/35">
                <button onClick={play} className="flex flex-col items-center gap-1.5 rounded-3xl bg-white/95 px-6 py-4 text-ink shadow-lift hover:bg-white sm:px-8 sm:py-6">
                  <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-brand text-xl text-white shadow-lift sm:h-16 sm:w-16 sm:text-2xl">▶</span>
                  <span className="font-serif text-lg font-semibold sm:text-xl">Play walkthrough</span>
                  <span className="text-xs text-ink-soft sm:text-sm">{fmt(total)} · {CHAPTERS.length} chapters</span>
                </button>
              </div>
            )}
          </div>
        </div>
        {/* Playback */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-paper-line px-3 py-2" role="group" aria-label="Playback">
          <button onClick={() => go(i - 1)} aria-label="Previous moment" className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-paper">⏮</button>
          <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="grid h-10 w-10 place-items-center rounded-full bg-brand text-white shadow-lift hover:bg-brand-deep">{playing ? "❚❚" : "▶"}</button>
          <button onClick={() => go(i + 1)} aria-label="Next moment" className="grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-paper">⏭</button>
          <div className="relative order-last mx-1 h-2 w-full rounded-full bg-paper-line sm:order-none sm:w-auto sm:flex-1" aria-label="Chapters" role="group">
            <span aria-hidden className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${(doneTo / total) * 100}%`, transition: playing && !reduced ? `width ${beat.ms / speed}ms linear` : "none" }} />
            {CHAPTERS.map((c, k) => {
              const a = starts[firstOf(k)], b = k + 1 < CHAPTERS.length ? starts[firstOf(k + 1)] : total;
              return <button key={c.key} onClick={() => go(firstOf(k))} aria-label={`Jump to ${chapterTitle(c.key)}`} title={chapterTitle(c.key)}
                className={cx("absolute -top-2 h-6 hover:bg-brand/10", k > 0 && "border-l-2 border-white")} style={{ left: `${(a / total) * 100}%`, width: `${((b - a) / total) * 100}%` }} />;
            })}
          </div>
          <span className="ml-auto text-xs tabular-nums text-ink-soft sm:ml-0">{fmt(starts[i])} / {fmt(total)}</span>
          <button onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed}×, change`} className="min-h-[36px] rounded-lg px-2 text-sm font-semibold text-ink hover:bg-paper">{speed}×</button>
        </div>
      </div>

      {/* Chapters: a column beside the player on wide screens, a row of icons under it on phones. */}
      <nav aria-label="Chapters" className="shrink-0 lg:w-52">
        <ol className="flex justify-between gap-1 lg:flex-col lg:justify-start lg:gap-1.5">
          {CHAPTERS.map((c, k) => {
            const w = STEP_WHY[c.key], st = stepOf(c.key), on = beat.chapter === k;
            const done = started && (beat.chapter > k || beat.kind === "end");
            return (
              <li key={c.key}>
                <button onClick={() => go(firstOf(k))} aria-current={on ? "step" : undefined} aria-label={chapterTitle(c.key)} title={chapterTitle(c.key)}
                  className={cx("flex items-center gap-2 rounded-xl border p-1.5 text-left text-sm transition-colors lg:w-full lg:px-2.5 lg:py-1.5", on ? "border-brand bg-brand text-white shadow-lift" : "border-paper-line bg-white text-ink hover:border-brand/40")}>
                  <span aria-hidden className="grid h-7 w-7 place-items-center text-lg">{w.emoji}</span>
                  <span className="hidden min-w-0 lg:block">
                    <span className={cx("block text-[10px] font-semibold uppercase tracking-wide", on ? "text-white/80" : "text-ink-soft")}>{st ? `Step ${st.n}` : "Overview"}{done && " ✓"}</span>
                    <span className="block truncate text-[13px] font-medium leading-tight">{st ? st.short : "What it is"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
    </Clock.Provider>
  );
}

// ------------------------------------------------------------------ a scene over a real screen
/** Where a box sits in the stage after zooming: the layer is scaled by s and moved by (tx, ty) %. */
function frame(scene: Scene, box: Box | undefined, sw: number, sh: number) {
  const s = box && scene.action === "zoom" ? 1.7 : box && scene.action === "type" ? 1.5 : 1;
  const c = box ? { x: ((box.x + box.w / 2) / sw) * 100, y: ((box.y + box.h / 2) / sh) * 100 } : { x: 50, y: 50 };
  const clamp = (v: number) => Math.max(100 - 100 * s, Math.min(0, v));
  const tx = clamp(50 - c.x * s), ty = clamp(50 - c.y * s);
  const map = (b: Box) => ({ left: tx + (s * b.x * 100) / sw, top: ty + (s * b.y * 100) / sh, width: (s * b.w * 100) / sw, height: (s * b.h * 100) / sh });
  return { s, tx, ty, map };
}
const pct = (r: { left: number; top: number; width: number; height: number }): CSSProperties => ({ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` });

function SceneView({ beat, scene, speed, reduced }: { beat: number; scene: Scene; speed: number; reduced: boolean }) {
  const shot = SHOTS[scene.shot];
  const box = scene.target ? shot.targets[scene.target] : undefined;
  const { s, tx, ty, map } = frame(scene, box, shot.w, shot.h);
  const r = box ? map(box) : null;
  // Phase 0: the cursor travels and the view zooms; phase 1: the click, the typing, the spotlight.
  const [phase, setPhase] = useState(0);
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    setPhase(reduced ? 1 : 0);
    setTyped(reduced ? scene.text?.length ?? 0 : 0);
    if (reduced) return;
    const t = setTimeout(() => setPhase(1), 850 / speed);
    return () => clearTimeout(t);
  }, [beat, reduced, speed, scene.text]);
  useEffect(() => {
    if (phase !== 1 || scene.action !== "type" || !scene.text || reduced) return;
    const n = scene.text.length;
    const t = setInterval(() => setTyped((k) => { if (k >= n) { clearInterval(t); return k; } return k + 1; }), 55 / speed);
    return () => clearInterval(t);
  }, [phase, scene.action, scene.text, reduced, speed]);

  const move = reduced ? "none" : `all 900ms ${EASE}`;
  // The cursor's tip: the middle of the target, or just inside a field we type into.
  const tip = r ? { x: scene.action === "type" ? r.left + Math.min(r.width * 0.12, 3) : r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${tx}%, ${ty}%) scale(${s})`, transition: reduced ? "none" : `transform 900ms ${EASE}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={scene.shot} src={shot.src} alt={scene.caption} width={shot.w} height={shot.h} className="h-full w-full animate-demo-fade object-cover" />
      </div>
      {r && scene.action === "spotlight" && phase === 1 && (
        <span aria-hidden className="absolute rounded-xl animate-demo-breathe" style={{ ...pct({ left: r.left - 0.6, top: r.top - 0.9, width: r.width + 1.2, height: r.height + 1.8 }), boxShadow: "0 0 0 3px rgba(99,102,241,.95), 0 0 0 9999px rgba(23,26,53,.42)", transition: move }} />
      )}
      {r && (scene.action === "click" || scene.action === "point") && (
        <span aria-hidden className={cx("absolute rounded-xl border-2 border-brand", scene.action === "point" && "border-dashed", phase === 1 ? "opacity-100" : "opacity-0")} style={{ ...pct({ left: r.left - 0.4, top: r.top - 0.6, width: r.width + 0.8, height: r.height + 1.2 }), transition: reduced ? "none" : `all 900ms ${EASE}, opacity 250ms` }} />
      )}
      {r && scene.action === "type" && phase === 1 && (
        <span aria-hidden className="absolute flex items-center overflow-hidden rounded-md border-2 border-brand bg-white px-[0.6%] text-ink shadow-lift" style={{ ...pct(r), fontSize: `${(14 / 1440) * 100 * s}cqw` }}>
          <span className="truncate">{scene.text?.slice(0, typed)}</span><span className="ml-px inline-block h-[1.1em] w-[2px] bg-ink animate-demo-caret" />
        </span>
      )}
      {tip && (
        <>
          {scene.action === "click" && phase === 1 && <span key={beat} aria-hidden className="absolute h-[5cqw] w-[5cqw] rounded-full border-4 border-brand animate-demo-ripple" style={{ left: `${tip.x}%`, top: `${tip.y}%` }} />}
          <Cursor x={tip.x} y={tip.y} reduced={reduced} pressed={scene.action === "click" && phase === 1} />
        </>
      )}
      {/* Subtitles on the screen itself, moved to the top when the action is low on the screen. */}
      <div className={cx("pointer-events-none absolute inset-x-0 z-20 flex justify-center px-[3cqw]", r && r.top + r.height / 2 > 60 ? "top-[2.5cqw]" : "bottom-[2.5cqw]")} aria-live="polite">
        <Subtitle key={beat} scene={scene} />
      </div>
    </div>
  );
}

function Cursor({ x, y, reduced, pressed }: { x: number; y: number; reduced: boolean; pressed: boolean }) {
  // It starts low in the middle and glides to each target, so moves read like a hand on a mouse.
  const [p, setP] = useState(reduced ? { x, y } : { x: 55, y: 85 });
  useEffect(() => { const f = requestAnimationFrame(() => setP({ x, y })); return () => cancelAnimationFrame(f); }, [x, y]);
  return (
    <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" className="absolute z-10 drop-shadow-md" style={{ left: `${p.x}%`, top: `${p.y}%`, transform: pressed ? "scale(0.85)" : "none", transition: reduced ? "none" : `left 850ms ${EASE}, top 850ms ${EASE}, transform 150ms` }}>
      <path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#fff" stroke="#171A35" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

// ------------------------------------------------------------------ cards
// Card text is sized to the stage (cqw) within readable limits, so a card always fits its frame.
function TitleCard({ chapter }: { chapter: number }) {
  const { speed } = useContext(Clock);
  const key = CHAPTERS[chapter].key, w = STEP_WHY[key], st = stepOf(key);
  const { at } = plan(titleLines(key));
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2.2cqw] overflow-hidden px-[5cqw] text-center text-white animate-demo-fade" style={{ backgroundImage: tour[st ? st.n : 0] }}>
      <p className="text-[clamp(9px,1.1cqw,12px)] font-bold uppercase tracking-widest text-white/85">{st ? `Step ${st.n} of ${STEPS.length}` : "Overview"}</p>
      <div aria-hidden className="grid h-[clamp(40px,10cqw,96px)] w-[clamp(40px,10cqw,96px)] place-items-center rounded-full bg-white text-[clamp(22px,5.4cqw,52px)] shadow-lift ring-[clamp(4px,0.8cqw,8px)] ring-white/25 animate-tour-pop">{w.emoji}</div>
      <p className="rounded-full bg-white/20 px-[1.4cqw] py-[0.4cqw] text-[clamp(9px,1.1cqw,12px)] font-bold uppercase tracking-widest animate-tour-rise" style={appear(at[0], speed)}><Stream text={w.badge} at={at[0]} /></p>
      <h2 className="max-w-[80cqw] font-serif text-[clamp(16px,4cqw,42px)] font-semibold leading-tight"><Stream text={w.headline} at={at[1]} /></h2>
      <ul className="flex flex-wrap justify-center gap-[0.9cqw]" aria-label="What it does">
        {w.does.map(([icon, label], n) => (
          <li key={label} className="flex items-center gap-1.5 rounded-full bg-white/20 px-[1.4cqw] py-[0.6cqw] text-[clamp(10px,1.5cqw,16px)] font-semibold backdrop-blur animate-tour-rise" style={appear(at[2 + n], speed)}><span aria-hidden>{icon}</span><span><Stream text={label} at={at[2 + n]} /></span></li>
        ))}
      </ul>
    </div>
  );
}

/** What the page gives you, as chips, and the one line that sets it apart. */
function SummaryCard({ chapter }: { chapter: number }) {
  const { speed } = useContext(Clock);
  const c = CHAPTERS[chapter], w = STEP_WHY[c.key];
  const { at } = plan(summaryLines(c));
  const F = c.features.length, B = c.benefits.length;
  const chip = "rounded-full px-[1.4cqw] py-[0.6cqw] text-[clamp(10px,1.6cqw,17px)] font-semibold animate-tour-pop";
  const row = (label: string, items: string[], from: number, tone: string) => (
    <div className="flex flex-wrap items-center gap-[0.9cqw]">
      <span className="w-full text-[clamp(9px,1.1cqw,12px)] font-bold uppercase tracking-widest text-ink-soft">{label}</span>
      {items.map((t, n) => <span key={t} className={cx(chip, tone)} style={appear(at[from + n], speed)}><Stream text={t} at={at[from + n]} /></span>)}
    </div>
  );
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-[2.4cqw] overflow-hidden bg-white px-[6cqw] animate-demo-fade">
      <p className="text-[clamp(9px,1.1cqw,12px)] font-bold uppercase tracking-widest text-glow">{chapterTitle(c.key)}</p>
      {row("Features", c.features, 0, "bg-brand-soft text-brand-deep")}
      {row("Benefits", c.benefits, F, "bg-tint-teal-soft text-tint-teal-ink")}
      <p className="flex items-start gap-[1cqw] rounded-[1.4cqw] bg-brand px-[1.6cqw] py-[1.1cqw] text-[clamp(10px,1.7cqw,18px)] text-white shadow-lift animate-tour-pop" style={appear(at[F + B], speed)}>
        <span aria-hidden>✅</span><span><span className="font-bold"><Stream text="Context Database:" at={at[F + B]} /></span> <Stream text={w.here} at={at[F + B] + 2 * WORD_MS} /></span>
      </p>
    </div>
  );
}

function EndCard({ onReplay }: { onReplay: () => void }) {
  const head = "AI needs context, not just content.";
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2.4cqw] px-[5cqw] text-center text-white animate-demo-fade" style={{ backgroundImage: tour[0] }}>
      <div aria-hidden className="grid h-[clamp(40px,10cqw,96px)] w-[clamp(40px,10cqw,96px)] place-items-center rounded-full bg-white text-[clamp(22px,5.4cqw,52px)] shadow-lift ring-[clamp(4px,0.8cqw,8px)] ring-white/25 animate-tour-pop">🧠</div>
      <h2 className="max-w-[80cqw] font-serif text-[clamp(16px,4cqw,42px)] font-semibold leading-tight"><Stream text={head} at={300} /></h2>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-flex min-h-[40px] items-center rounded-full bg-white px-5 text-sm font-bold text-brand-deep shadow-lift hover:bg-brand-soft">Open the app →</Link>
        <button onClick={onReplay} className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-5 text-sm font-semibold text-white hover:bg-white/30">↺ Replay</button>
      </div>
    </div>
  );
}

/** The narration, as a subtitle centred on the screen: what to do, streaming word by word. */
function Subtitle({ scene }: { scene: Scene }) {
  const { speed } = useContext(Clock);
  return (
    <p className="flex max-w-[88cqw] items-center gap-[1.2cqw] rounded-[1.6cqw] bg-ink/80 px-[1.8cqw] py-[1cqw] text-[clamp(14px,2.2cqw,24px)] font-medium leading-snug text-white shadow-lift backdrop-blur animate-tour-rise">
      <span className="shrink-0 rounded-full bg-white/15 px-[0.9em] py-[0.25em] text-[0.68em] font-bold"><span aria-hidden>{VERB[scene.action][0]}</span> {VERB[scene.action][1]}</span>
      <span className="min-w-0">
        <Stream text={scene.caption} />
        {scene.action === "type" && scene.text && <span className="ml-[0.4em] inline-block rounded bg-white/15 px-[0.4em] font-mono text-[0.85em] text-tint-cyan-soft animate-tour-rise" style={appear(streamMs(scene.caption), speed)}>“{scene.text}”</span>}
      </span>
    </p>
  );
}
