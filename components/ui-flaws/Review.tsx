"use client";
/**
 * /show-ui-flaws: a design review that walks through every page of the 8-step journey on real
 * screenshots. Each page opens with its quick tests (the squint test on a blurred copy, the
 * five-second test, a declutter count), then its flaws one at a time: a hand-drawn mark on the
 * screen, the rest dimmed, and a card with what's wrong, the fix and the principle it breaks.
 * Next moves to the next flaw; after a page's last flaw the next page slides in.
 */
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { cx } from "@/components/ui";
import { CAPTURED, PAGES, PRINCIPLES, SHOTS, STOPS, stopHash, type Box, type PrincipleId, type Severity, type Stop } from "@/lib/uiFlaws/flaws";

type Item = { kind: "intro" } | Stop | { kind: "end" };
const SEV: Record<Severity, { label: string; cls: string }> = {
  high: { label: "High", cls: "bg-bad text-white" },
  medium: { label: "Medium", cls: "bg-warn-soft text-warn" },
  low: { label: "Low", cls: "bg-paper-peri text-ink" },
};
const ALL_FLAWS = PAGES.flatMap((p) => p.flaws);
const pct = (b: Box, w: number, h: number): CSSProperties => ({ left: `${(b.x / w) * 100}%`, top: `${(b.y / h) * 100}%`, width: `${(b.w / w) * 100}%`, height: `${(b.h / h) * 100}%` });

/** A rounded rectangle traced twice with a slight wobble, like a marker pen. Deterministic per box. */
function roughPath(b: Box, seed: number, pad = 8) {
  const x = b.x - pad, y = b.y - pad, w = b.w + pad * 2, h = b.h + pad * 2, r = Math.min(18, w / 4, h / 4);
  let s = seed;
  const j = () => { s = (s * 9301 + 49297) % 233280; return (s / 233280 - 0.5) * 6; };
  const loop = () => `M${x + r + j()},${y + j()} L${x + w - r + j()},${y + j()} Q${x + w},${y} ${x + w + j()},${y + r + j()} L${x + w + j()},${y + h - r + j()} Q${x + w},${y + h} ${x + w - r + j()},${y + h + j()} L${x + r + j()},${y + h + j()} Q${x},${y + h} ${x + j()},${y + h - r + j()} L${x + j()},${y + r + j()} Q${x},${y} ${x + r + j() + 10},${y + j()}`;
  return `${loop()} ${loop()}`;
}

export function Review() {
  const [only, setOnly] = useState<PrincipleId | "">("");
  const items: Item[] = useMemo(() => {
    const stops = only ? STOPS.filter((s) => s.kind === "flaw" && PAGES[s.page].flaws[s.flaw].principle === only) : STOPS;
    return [{ kind: "intro" }, ...stops, { kind: "end" }];
  }, [only]);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [menu, setMenu] = useState(false);
  const item = items[Math.min(i, items.length - 1)];
  const go = (n: number) => { const k = Math.max(0, Math.min(items.length - 1, n)); setDir(k >= i ? 1 : -1); setI(k); setMenu(false); };

  // #discover-areas-2 opens that flaw; the address follows the review.
  useEffect(() => {
    const open = () => {
      const h = location.hash.slice(1);
      const k = items.findIndex((x) => x.kind !== "intro" && x.kind !== "end" && stopHash(x) === h);
      if (k > 0) setI(k);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [items]);
  useEffect(() => {
    const h = item.kind === "intro" ? "" : item.kind === "end" ? "#end" : `#${stopHash(item)}`;
    if (location.hash !== h) history.replaceState(null, "", h || location.pathname);
  }, [item]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(i + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(i - 1); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const page = item.kind === "intro" || item.kind === "end" ? null : PAGES[item.page];
  const flawsDone = items.slice(0, i + 1).filter((x) => x.kind === "flaw").length;
  const flawsAll = items.filter((x) => x.kind === "flaw").length;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-hero">
      <style>{`
        @keyframes uf-in-r { from { transform: translateX(8%); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes uf-in-l { from { transform: translateX(-8%); opacity: 0 } to { transform: none; opacity: 1 } }
        @keyframes uf-draw { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
        .uf-slide-r { animation: uf-in-r 420ms cubic-bezier(.2,.8,.2,1) both } .uf-slide-l { animation: uf-in-l 420ms cubic-bezier(.2,.8,.2,1) both }
        .uf-draw { stroke-dasharray: 1; animation: uf-draw 600ms ease-out both }
        .uf-move { transition: all 450ms cubic-bezier(.2,.8,.2,1) }
        @media (prefers-reduced-motion: reduce) { .uf-slide-r, .uf-slide-l, .uf-draw { animation: none } .uf-move { transition: none } }
      `}</style>
      <header className="mx-auto flex w-full max-w-7xl shrink-0 flex-wrap items-center gap-2 px-3 pt-3 sm:px-4">
        <h1 className="min-w-0 flex-1 truncate font-serif text-lg font-semibold text-ink">UI flaws <span className="font-sans text-sm font-normal text-ink-soft">· a design review of all 8 steps</span></h1>
        <label className="sr-only" htmlFor="uf-principle">Show only one principle</label>
        <select id="uf-principle" value={only} onChange={(e) => { setOnly(e.target.value as PrincipleId | ""); setI(e.target.value ? 1 : 0); }}
          className="min-h-[36px] max-w-[48vw] rounded-full border border-paper-line bg-white px-3 text-sm text-ink">
          <option value="">All principles</option>
          {(Object.keys(PRINCIPLES) as PrincipleId[]).map((k) => {
            const n = ALL_FLAWS.filter((f) => f.principle === k).length;
            return n ? <option key={k} value={k}>{PRINCIPLES[k].name} ({n})</option> : null;
          })}
        </select>
        <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-controls="uf-index" className="inline-flex min-h-[36px] items-center rounded-full border border-paper-line bg-white px-3 text-sm font-semibold text-ink hover:bg-brand-soft">Pages</button>
      </header>

      {menu && (
        <nav id="uf-index" aria-label="Pages" className="mx-auto mt-2 w-full max-w-7xl px-3 sm:px-4">
          <ol className="grid max-h-[50vh] gap-1 overflow-y-auto rounded-2xl border border-paper-line bg-white p-2 shadow-lift sm:grid-cols-2 lg:grid-cols-3">
            {PAGES.map((p, pi) => {
              const k = items.findIndex((x) => x.kind !== "intro" && x.kind !== "end" && x.page === pi);
              return (
                <li key={p.id}>
                  <button type="button" disabled={k < 0} onClick={() => go(k)} className={cx("flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm disabled:opacity-40", page?.id === p.id ? "bg-brand-soft text-ink" : "text-ink hover:bg-paper")}>
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-bold text-white">{p.step}</span>
                    <span className="min-w-0 flex-1 truncate">{p.stepName} · {p.title}</span>
                    <span className="shrink-0 text-xs text-ink-soft">{p.flaws.length}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-3 px-3 py-3 sm:px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-1">
        {page ? <Stage key={`p${PAGES.indexOf(page)}`} page={page} item={item as Stop} dir={dir} /> : <Cover end={item.kind === "end"} onStart={() => go(1)} onRestart={() => { setOnly(""); go(0); }} />}
        {page && <Card page={page} item={item as Stop} />}
      </main>

      <footer className="mx-auto w-full max-w-7xl shrink-0 px-3 pb-3 sm:px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-paper-line bg-white px-3 py-2 shadow-card">
          <button type="button" onClick={() => go(i - 1)} disabled={i === 0} className="min-h-[44px] rounded-xl px-3 text-sm font-semibold text-ink hover:bg-paper disabled:opacity-40">← Previous</button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-ink-soft" aria-live="polite">{item.kind === "intro" ? `${flawsAll} flaws on ${PAGES.length} pages` : `Flaw ${flawsDone} of ${flawsAll}`}{page ? ` · Step ${page.step} · ${page.title}` : ""}</p>
            <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-paper-line"><span className="block h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${(i / (items.length - 1)) * 100}%` }} /></span>
          </div>
          <button type="button" onClick={() => go(i + 1)} disabled={i === items.length - 1} className="min-h-[44px] rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep disabled:opacity-40">{item.kind === "intro" ? "Start →" : "Next →"}</button>
        </div>
      </footer>
    </div>
  );
}

/** The screenshot, blurred for the page's tests, with the current flaw drawn on it. */
function Stage({ page, item, dir }: { page: (typeof PAGES)[number]; item: Stop; dir: number }) {
  const shot = SHOTS[page.shot];
  const flaw = item.kind === "flaw" ? page.flaws[item.flaw] : null;
  const box = flaw ? shot.targets[flaw.target] : null;
  const tests = item.kind === "tests";
  // On a narrow screen, move in on the flaw so the mark is big enough to see.
  const narrow = useNarrow();
  const z = narrow && box ? Math.max(1, Math.min(2.4, Math.min(shot.w / (box.w + 160), shot.h / (box.h + 120)))) : 1;
  const cxp = box ? ((box.x + box.w / 2) / shot.w) * 100 : 50, cyp = box ? ((box.y + box.h / 2) / shot.h) * 100 : 50;
  const clampT = (c: number) => Math.min(0, Math.max(100 - 100 * z, 50 - c * z));
  const zoom: CSSProperties = { transform: `translate(${clampT(cxp)}%, ${clampT(cyp)}%) scale(${z})`, transformOrigin: "0 0" };
  return (
    <section aria-label={`Screenshot: Step ${page.step}, ${page.title}`} className="flex shrink-0 items-start justify-center lg:min-h-0 lg:shrink lg:items-center">
      <div className={cx("relative w-full overflow-hidden rounded-2xl border border-paper-line bg-white shadow-lift [container-type:inline-size]", dir > 0 ? "uf-slide-r" : "uf-slide-l")} style={{ aspectRatio: `${shot.w} / ${shot.h}`, maxHeight: "100%" }}>
        <div className="uf-move absolute inset-0" style={zoom}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shot.src} alt={`${page.stepName}: ${page.title}`} width={shot.w} height={shot.h} className="absolute inset-0 h-full w-full object-cover transition-[filter] duration-500" style={{ filter: tests ? "blur(6px) grayscale(0.6)" : "none" }} />
        {tests && <span className="absolute left-[2cqw] top-[2cqw] rounded-full bg-ink/85 px-[1.4cqw] py-[0.5cqw] text-[max(11px,1.2cqw)] font-semibold text-white">Squint test: the page, blurred</span>}
        {box && flaw && (
          <>
            {/* Dim the rest so one thing has focus. */}
            <span aria-hidden className="uf-move absolute rounded-xl" style={{ ...pct({ x: box.x - 8, y: box.y - 8, w: box.w + 16, h: box.h + 16 }, shot.w, shot.h), boxShadow: "0 0 0 9999px rgba(23,26,53,.45)" }} />
            <svg aria-hidden viewBox={`0 0 ${shot.w} ${shot.h}`} className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
              <path key={`${page.id}-${item.flaw}`} className="uf-draw" pathLength={1} d={roughPath(box, item.flaw * 7 + 3)} fill="none" stroke="#E0457A" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span aria-hidden className="uf-move absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#E0457A] font-bold text-white shadow-lift" style={{ left: `${((box.x - 8) / shot.w) * 100}%`, top: `${((box.y - 8) / shot.h) * 100}%`, width: `max(${22 / z}px, ${2.4 / z}cqw)`, height: `max(${22 / z}px, ${2.4 / z}cqw)`, fontSize: `max(${11 / z}px, ${1.2 / z}cqw)` }}>{item.flaw + 1}</span>
          </>
        )}
        </div>
      </div>
    </section>
  );
}

function useNarrow() {
  const [n, setN] = useState(false);
  useEffect(() => {
    const m = matchMedia("(max-width: 639px)");
    const on = () => setN(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return n;
}

/** What's wrong, the fix and the principle; or, at the start of a page, its quick tests. */
function Card({ page, item }: { page: (typeof PAGES)[number]; item: Stop }) {
  const flaw = item.kind === "flaw" ? page.flaws[item.flaw] : null;
  return (
    <aside aria-label={flaw ? "Flaw" : "Quick tests"} className="min-h-0 flex-1 overflow-y-auto lg:flex-none rounded-2xl border border-paper-line bg-white p-4 shadow-card">
      <p className="text-[11px] font-bold uppercase tracking-widest text-glow">Step {page.step} · {page.stepName}</p>
      <h2 className="font-serif text-lg font-semibold leading-snug text-ink">{page.title}</h2>
      {!flaw ? (
        <div className="mt-3 space-y-3 text-sm">
          <section>
            <h3 className="font-semibold text-ink">Squint test</h3>
            <p className="text-ink">{page.squint}</p>
          </section>
          <section>
            <h3 className="font-semibold text-ink">Five-second test</h3>
            <p className="text-ink">{page.fiveSec}</p>
          </section>
          <section>
            <h3 className="font-semibold text-ink">Declutter count</h3>
            <p className="text-ink">About <b>{page.declutter.shown}</b> things on screen; about <b>{page.declutter.needed}</b> help you {page.declutter.job}.</p>
            <span aria-hidden className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-bad-soft"><span className="bg-ok" style={{ width: `${(page.declutter.needed / page.declutter.shown) * 100}%` }} /></span>
          </section>
          <p className="text-ink-soft">{page.flaws.length} flaws on this page. Press Next.</p>
        </div>
      ) : (
        <div className="mt-2 space-y-2.5 text-sm">
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[#E0457A] px-2 py-0.5 text-xs font-bold text-white">Flaw {item.flaw + 1} of {page.flaws.length}</span>
            <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", SEV[flaw.severity].cls)}>{SEV[flaw.severity].label}</span>
          </p>
          <h3 className="text-base font-semibold text-ink">{flaw.title}</h3>
          <p className="text-ink"><b>What&apos;s wrong.</b> {flaw.wrong}</p>
          <p className="rounded-xl bg-ok-soft px-3 py-2 text-ink"><b className="text-tint-teal-ink">Fix.</b> {flaw.fix}</p>
          <p className="rounded-xl bg-tint-violet-soft px-3 py-2 text-tint-violet-ink"><b>Breaks: {PRINCIPLES[flaw.principle].name}.</b> {PRINCIPLES[flaw.principle].rule}</p>
        </div>
      )}
    </aside>
  );
}

function Cover({ end, onStart, onRestart }: { end: boolean; onStart: () => void; onRestart: () => void }) {
  const by = (s: Severity) => ALL_FLAWS.filter((f) => f.severity === s).length;
  const top = (Object.keys(PRINCIPLES) as PrincipleId[]).map((k) => [k, ALL_FLAWS.filter((f) => f.principle === k).length] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return (
    <section className="col-span-full flex min-h-0 items-center justify-center overflow-y-auto">
      <div className="w-full max-w-2xl rounded-3xl border border-paper-line bg-white p-6 shadow-lift sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-glow">{end ? "That's the review" : "Design review"}</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-ink sm:text-3xl">{end ? `${ALL_FLAWS.length} flaws across ${PAGES.length} pages` : "What a designer would flag, page by page"}</h2>
        {!end && <p className="mt-2 text-ink">Every page of the 8-step journey, on real screenshots. Each page starts with a squint test, a five-second test and a declutter count, then shows its flaws one at a time: what&apos;s wrong, a one-line fix, and the design principle it breaks. The live pages are not changed.</p>}
        <ul className="mt-4 grid grid-cols-3 gap-2 text-center" aria-label="Flaws by severity">
          {(["high", "medium", "low"] as const).map((s) => <li key={s} className="rounded-2xl border border-paper-line p-3"><span className="block font-serif text-2xl font-semibold text-ink">{by(s)}</span><span className={cx("mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold", SEV[s].cls)}>{SEV[s].label}</span></li>)}
        </ul>
        <p className="mt-4 text-sm text-ink"><b>Most common:</b> {top.map(([k, n]) => `${PRINCIPLES[k].name} (${n})`).join(", ")}.</p>
        <p className="mt-1 text-xs text-ink-soft">Screens captured on {CAPTURED}, from the offline demo data. Use ← and → to move.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {end ? <button type="button" onClick={onRestart} className="min-h-[44px] rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep">↺ Start again</button>
            : <button type="button" onClick={onStart} className="min-h-[44px] rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-lift hover:bg-brand-deep">Start the review →</button>}
          <Link href="/" prefetch={false} className="inline-flex min-h-[44px] items-center rounded-xl border border-paper-line px-4 text-sm font-semibold text-ink hover:bg-paper">Open the app</Link>
        </div>
      </div>
    </section>
  );
}
