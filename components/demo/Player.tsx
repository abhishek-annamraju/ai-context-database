"use client";
/**
 * The /demo walkthrough player. It plays like a video: each chapter's tutorial card, then real
 * screenshots with a cursor that moves to what you'd click, ripples on clicks, types into
 * fields, spotlights and zooms; then the page's features and benefits. Play/pause, chapters, a
 * scrubber, speed, keyboard (Space, ←, →), #step-N deep links and a plain-text transcript.
 * Every line of text streams in word by word, like narration. Reduced motion shows each
 * moment's final state without movement.
 */
import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CHAPTERS, SHOTS, WORD_MS, beats as makeBeats, chapterHash, chapterTitle, plan, stepOf, streamMs, summaryLines, titleLines, type Action, type Beat, type Box, type Scene } from "@/lib/demo/script";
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
  return <>{words.map((w, k) => <span key={k} className="transition-opacity duration-200" style={{ opacity: k < n ? 1 : 0 }}>{w}{k < words.length - 1 ? " " : ""}</span>)}</>;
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
  const [transcript, setTranscript] = useState(false);
  const reduced = useReducedMotion();
  const beat = all[i];

  const go = (n: number) => { setI(Math.max(0, Math.min(all.length - 1, n))); setStarted(true); };
  const play = () => { if (beat.kind === "end") setI(0); setStarted(true); setPlaying(true); };
  const toggle = () => (playing ? setPlaying(false) : play());

  // #step-5 opens that chapter; the address follows the chapter while it plays.
  useEffect(() => {
    const c = CHAPTERS.findIndex((ch) => chapterHash(ch.key) === location.hash.slice(1));
    if (c > 0) { setI(firstOf(c)); setStarted(true); }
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
    <div className="mx-auto grid max-w-7xl gap-5 px-4 pb-16 pt-4 lg:grid-cols-[minmax(0,1fr)_250px]">
      <div className="min-w-0">
        {/* A browser window around the walkthrough. */}
        <div className="overflow-hidden rounded-2xl border border-paper-line bg-white shadow-lift">
          <div className="flex items-center gap-2 border-b border-paper-line bg-paper px-3 py-2">
            <span aria-hidden className="flex gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-tint-rose-solid/70" /><span className="h-2.5 w-2.5 rounded-full bg-tint-amber-solid/70" /><span className="h-2.5 w-2.5 rounded-full bg-tint-teal-solid/70" /></span>
            <span className="min-w-0 flex-1 truncate rounded-md bg-white px-3 py-1 font-mono text-xs text-ink-soft" aria-label="Page shown">context-database{url}</span>
          </div>
          <div className={cx("relative overflow-hidden bg-paper [container-type:inline-size]", beat.kind === "scene" ? "aspect-[1440/900]" : "min-h-[380px] lg:min-h-0 lg:aspect-[1440/900]")}>
            {beat.kind === "scene" && <SceneView key="scene" beat={i} scene={beat.scene} speed={speed} reduced={reduced} />}
            {beat.kind === "title" && <TitleCard key={`t${i}`} chapter={beat.chapter} />}
            {beat.kind === "summary" && <SummaryCard key={`s${i}`} chapter={beat.chapter} />}
            {beat.kind === "end" && <EndCard onReplay={() => { setI(0); setPlaying(true); }} />}
            {!started && (
              <div className="absolute inset-0 grid place-items-center bg-ink/35">
                <button onClick={play} className="flex flex-col items-center gap-2 rounded-3xl bg-white/95 px-8 py-6 text-ink shadow-lift hover:bg-white">
                  <span aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-brand text-2xl text-white shadow-lift">▶</span>
                  <span className="font-serif text-xl font-semibold">Play walkthrough</span>
                  <span className="text-sm text-ink-soft">{CHAPTERS.length} chapters · about {Math.round(total / 60000)} minutes</span>
                </button>
              </div>
            )}
          </div>
          <Caption key={i} beat={beat} />
          {/* Playback */}
          <div className="flex flex-wrap items-center gap-2 border-t border-paper-line px-3 py-2.5" role="group" aria-label="Playback">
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
            <span className="text-xs tabular-nums text-ink-soft">{fmt(starts[i])} / {fmt(total)}</span>
            <button onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed}×, change`} className="min-h-[36px] rounded-lg px-2 text-sm font-semibold text-ink hover:bg-paper">{speed}×</button>
            <button onClick={() => setTranscript((t) => !t)} aria-pressed={transcript} className={cx("min-h-[36px] rounded-lg px-2.5 text-sm font-medium", transcript ? "bg-brand-soft text-brand-deep" : "text-ink hover:bg-paper")}>Transcript</button>
          </div>
        </div>
        {transcript && <Transcript />}
      </div>

      <nav aria-label="Chapters" className="lg:sticky lg:top-4 lg:self-start">
        <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {CHAPTERS.map((c, k) => {
            const w = STEP_WHY[c.key], st = stepOf(c.key), on = beat.chapter === k;
            const done = started && (beat.chapter > k || beat.kind === "end");
            return (
              <li key={c.key} className="shrink-0">
                <button onClick={() => go(firstOf(k))} aria-current={on ? "step" : undefined}
                  className={cx("flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm transition-colors", on ? "border-brand bg-brand text-white shadow-lift" : "border-paper-line bg-white text-ink hover:border-brand/40")}>
                  <span aria-hidden className="text-lg">{w.emoji}</span>
                  <span className="min-w-0">
                    <span className={cx("block text-[11px] font-semibold uppercase tracking-wide", on ? "text-white/80" : "text-ink-soft")}>{st ? `Step ${st.n}` : "Overview"}{done && " ✓"}</span>
                    <span className="block whitespace-nowrap font-medium lg:whitespace-normal">{st ? st.short : "What it is"}</span>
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
function TitleCard({ chapter }: { chapter: number }) {
  const { speed } = useContext(Clock);
  const key = CHAPTERS[chapter].key, w = STEP_WHY[key], st = stepOf(key);
  const { at } = plan(titleLines(key));
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-hidden px-6 py-8 text-center text-white animate-demo-fade lg:gap-4" style={{ backgroundImage: tour[st ? st.n : 0] }}>
      <p className="text-xs font-bold uppercase tracking-widest text-white/85">{st ? `Step ${st.n} of ${STEPS.length} · ${st.title}` : "Overview"}</p>
      <div aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-white text-4xl shadow-lift ring-8 ring-white/25 animate-tour-pop lg:h-24 lg:w-24 lg:text-5xl">{w.emoji}</div>
      <p className="rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-widest animate-tour-rise" style={appear(at[0], speed)}><Stream text={w.badge} at={at[0]} /></p>
      <h2 className="max-w-2xl font-serif text-2xl font-semibold leading-tight sm:text-3xl lg:text-4xl"><Stream text={w.headline} at={at[1]} /></h2>
      <ul className="mt-1 flex flex-wrap justify-center gap-2" aria-label="What it does">
        {w.does.map(([icon, label], n) => (
          <li key={label} className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-sm font-semibold backdrop-blur animate-tour-rise" style={appear(at[2 + n], speed)}><span aria-hidden>{icon}</span><span><Stream text={label} at={at[2 + n]} /></span></li>
        ))}
      </ul>
    </div>
  );
}

function SummaryCard({ chapter }: { chapter: number }) {
  const { speed } = useContext(Clock);
  const c = CHAPTERS[chapter], w = STEP_WHY[c.key];
  const { at } = plan(summaryLines(c));
  const F = c.features.length, B = c.benefits.length;
  const label = 2 * WORD_MS; // "Traditional RAG:" / "Context Database:" stream first, then the rest of the line
  return (
    <div className="absolute inset-0 flex flex-col justify-center overflow-y-auto bg-white px-5 py-5 animate-demo-fade sm:px-10 lg:py-8">
      <p className="text-xs font-bold uppercase tracking-widest text-glow">{chapterTitle(c.key)}</p>
      <h2 className="font-serif text-2xl font-semibold text-ink lg:text-3xl">Features & benefits</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:mt-5 lg:gap-8">
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-soft">Features</h3>
          <ul className="mt-1.5 space-y-1.5">{c.features.map((f, n) => <li key={f} className="flex gap-2 text-sm text-ink lg:text-base"><span aria-hidden className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand text-[10px] text-white animate-tour-pop" style={appear(at[n], speed)}>✓</span><span><Stream text={f} at={at[n]} /></span></li>)}</ul>
        </div>
        <div>
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-ink-soft">Benefits</h3>
          <ul className="mt-1.5 space-y-1.5">{c.benefits.map((b, n) => <li key={b} className="flex gap-2 text-sm text-ink lg:text-base"><span aria-hidden className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-tint-teal-solid text-[10px] text-white animate-tour-pop" style={appear(at[F + n], speed)}>★</span><span><Stream text={b} at={at[F + n]} /></span></li>)}</ul>
        </div>
      </div>
      <ul className="mt-4 space-y-1.5 lg:mt-6" aria-label="Compared with">
        <li className="flex items-start gap-2.5 rounded-xl bg-paper-peri px-3 py-2 text-sm text-ink-soft animate-tour-rise lg:text-base" style={appear(at[F + B], speed)}><span aria-hidden>❌</span><span><span className="font-semibold text-ink"><Stream text="Traditional RAG:" at={at[F + B]} /></span> <Stream text={w.rag} at={at[F + B] + label} /></span></li>
        <li className="flex items-start gap-2.5 rounded-xl bg-brand px-3 py-2.5 text-sm text-white shadow-lift animate-tour-pop lg:text-base" style={appear(at[F + B + 1], speed)}><span aria-hidden>✅</span><span><span className="font-bold"><Stream text="Context Database:" at={at[F + B + 1]} /></span> <Stream text={w.here} at={at[F + B + 1] + label} /></span></li>
      </ul>
    </div>
  );
}

function EndCard({ onReplay }: { onReplay: () => void }) {
  const head = "AI needs context, not just content.", line = "That's the AI Context Database, from your questions to a launch you can trust.";
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center text-white animate-demo-fade" style={{ backgroundImage: tour[0] }}>
      <div aria-hidden className="grid h-20 w-20 place-items-center rounded-full bg-white text-5xl shadow-lift ring-8 ring-white/25 animate-tour-pop">🧠</div>
      <h2 className="max-w-xl font-serif text-3xl font-semibold leading-tight"><Stream text={head} at={300} /></h2>
      <p className="max-w-md text-white/90"><Stream text={line} at={300 + streamMs(head) + 200} /></p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/" className="inline-flex min-h-[44px] items-center rounded-full bg-white px-5 font-bold text-brand-deep shadow-lift hover:bg-brand-soft">Open the app →</Link>
        <button onClick={onReplay} className="inline-flex min-h-[44px] items-center rounded-full bg-white/20 px-5 font-semibold text-white hover:bg-white/30">↺ Replay</button>
      </div>
    </div>
  );
}

/** The narration under the screen: it streams with each moment. */
function Caption({ beat }: { beat: Beat }) {
  const { speed } = useContext(Clock);
  const c = CHAPTERS[beat.chapter];
  const text = beat.kind === "scene" ? beat.scene.caption
    : beat.kind === "title" ? `${chapterTitle(c.key)}. ${STEP_WHY[c.key].headline}`
    : beat.kind === "summary" ? `What you get from ${chapterTitle(c.key).replace(/^Step \d+ · /, "")}: the features, and why they matter.`
    : "That's the whole journey. Open the app to try it yourself.";
  return (
    <div className="flex min-h-[76px] items-start gap-3 border-t border-paper-line px-4 py-3" aria-live="polite">
      {beat.kind === "scene" && <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-deep animate-tour-pop"><span aria-hidden>{VERB[beat.scene.action][0]}</span>{VERB[beat.scene.action][1]}</span>}
      <p className="min-w-0 text-base text-ink sm:text-lg">
        <Stream text={text} />
        {beat.kind === "scene" && beat.scene.action === "type" && beat.scene.text && <span className="ml-1 rounded bg-paper px-1.5 font-mono text-sm text-brand-deep animate-tour-rise" style={appear(streamMs(text), speed)}>“{beat.scene.text}”</span>}
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ the same walkthrough as text
function Transcript() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, []);
  return (
    <section ref={ref} aria-labelledby="tr-h" className="mt-5 rounded-2xl border border-paper-line bg-white p-5 shadow-card">
      <h2 id="tr-h" className="font-serif text-xl font-semibold text-ink">Transcript: where to click, what to fill in</h2>
      <div className="mt-3 space-y-5">
        {CHAPTERS.map((c) => (
          <div key={c.key}>
            <h3 className="font-semibold text-ink">{chapterTitle(c.key)}: {STEP_WHY[c.key].headline}</h3>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-ink">
              {c.scenes.map((sc, n) => <li key={n}><span className="font-semibold text-brand-deep">{VERB[sc.action][1]}:</span> {sc.caption}{sc.text && <> Type “{sc.text}”.</>}</li>)}
            </ol>
            <p className="mt-1 text-sm text-ink"><span className="font-semibold">Features:</span> {c.features.join("; ")}.</p>
            <p className="text-sm text-ink"><span className="font-semibold">Benefits:</span> {c.benefits.join("; ")}.</p>
          </div>
        ))}
      </div>
    </section>
  );
}
