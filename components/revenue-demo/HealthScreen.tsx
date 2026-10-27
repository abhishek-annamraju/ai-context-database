"use client";
/**
 * Step 5 · Messiness, health & readiness, shaped like the app's Step 5: one readiness score and
 * what holds it back, the ten traps clustered by kind, one trap opened with its evidence and the
 * ways to resolve it, and the conflicting definitions tested on the data.
 */
import { useMemo } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Book } from "@/lib/demos/revenue/book";
import { SOURCES } from "@/lib/demos/revenue/data";
import type { RevenueKB } from "@/lib/demos/revenue/kb";
import { STEP_SCENES, type DemoFacts, type RSceneId } from "@/lib/demos/revenue/script";
import { CLUSTERS, FIXES, SEVERITY, clusterOf, healthStats, readiness, type Resolution } from "@/lib/demos/revenue/steps";
import { TRAPS, TRAP_IDS, trapMeta, type TrapId } from "@/lib/demos/revenue/traps";
import { tintAt } from "@/lib/tints";
import { Head, Ring, ViewTabs } from "./AppParts";
import { SnapshotDiff } from "./SnapshotDiff";
import { Cites, money } from "./parts";

/** The trap the Resolve view opens. */
const OPEN: TrapId = "T1";
const STAGGER = 140;

export function HealthScreen({ scene, kb, book, facts, onWhy, onScene }: { scene: RSceneId; kb: RevenueKB; book: Book; facts: DemoFacts; onWhy: () => void; onScene: (s: RSceneId) => void }) {
  const at = useSceneTime(STEP_SCENES[5], scene);
  const a = at("h-found"), e = at("h-evidence"), r = at("h-resolve"), c = at("h-conflict");
  // "Resolve with AI" applies the playbook's fix to each trap in turn.
  const k = r === Infinity ? TRAP_IDS.length : r < ACT ? 0 : Math.min(TRAP_IDS.length, Math.floor((r - ACT - 300) / STAGGER) + 1);
  const rd = useMemo(() => {
    const done: Partial<Record<TrapId, Resolution>> = Object.fromEntries(TRAP_IDS.slice(0, Math.max(0, k)).map((id) => [id, { how: "ai", choice: FIXES[id][0] }]));
    return readiness(kb, book, done, [], SOURCES);
  }, [kb, book, k]);
  const stats = useMemo(() => healthStats(kb, book), [kb, book]);
  const view = scene === "h-found" ? "h-found" : scene === "h-evidence" || scene === "h-resolve" ? "h-evidence" : "h-conflict";
  const resolved = Math.max(0, k);
  return (
    <div className="flex flex-col gap-3">
      <Head n={5} sub="How ready the context database is to answer, and what holds it back." todo="Check the score, then resolve what holds it back." onWhy={onWhy} />
      <Readiness rd={rd} now={a} start={facts.readiness.start} onResolve={() => onScene("h-evidence")} />
      <ul aria-label="Health in numbers" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {([
          ["High-severity traps", String(stats.high), "most likely to give wrong answers"],
          ["Deals affected", String(stats.deals), "named in the evidence"],
          ["Sources involved", `${stats.sources} of ${SOURCES.length}`, "where the evidence lives"],
          ["Evidence passages", String(stats.passages), "each with its exact words"],
          ["Traps resolved", `${resolved} of ${stats.found}`, "by you or with AI, each recorded"],
        ] as const).map(([l, v, note], i) => (
          <li key={l} className={cx("rounded-2xl border border-paper-line bg-white px-2.5 py-2 shadow-card", i === 4 && "col-span-2 sm:col-span-1")}>
            <p className="text-[11px] text-ink-soft">{l}</p><p className="font-serif text-xl font-semibold text-ink">{v}</p><p className="text-[11px] text-ink-soft">{note}</p>
          </li>
        ))}
      </ul>
      <ViewTabs label="Health views" current={view} onScene={onScene} views={[["h-found", "Clusters"], ["h-evidence", `Resolve (${resolved}/${stats.found})`], ["h-conflict", "Knowledge health"]]} />
      {view === "h-found" && <Clusters book={book} now={a} />}
      {view === "h-evidence" && <Resolve book={book} evidence={e >= ACT} resolved={resolved} />}
      {view === "h-conflict" && <Health kb={kb} book={book} tested={c >= ACT} now={c} />}
      {view !== "h-conflict" && <TrapRows book={book} resolved={resolved} now={view === "h-found" ? a : Infinity} />}
    </div>
  );
}

// ------------------------------------------------------------------ the score
function Readiness({ rd, now, start, onResolve }: { rd: ReturnType<typeof readiness>; now: number; start: number; onResolve: () => void }) {
  const shown = now === Infinity ? rd.score : Math.round(start * progress(now, 200, 900));
  const ready = rd.score >= 80;
  const gain = [...rd.parts].sort((x, y) => (1 - y.value) * y.weight - (1 - x.value) * x.weight)[0];
  const open = rd.parts[0].detail.match(/^(\d+) of (\d+)$/);
  return (
    <section data-cue="readiness" className="rounded-2xl border border-paper-line bg-white p-3 shadow-card lg:p-4">
      <div className="grid gap-3 md:grid-cols-[auto_1fr]">
        <div className="flex items-center gap-3">
          <span className={ready ? "text-ok" : "text-bad"}><Ring value={shown} total={100} size={76} label={`Readiness ${shown} out of 100`}><span className="font-serif text-2xl font-semibold text-ink" data-testid="readiness-score">{shown}</span></Ring></span>
          <div className="max-w-[12rem]">
            <p className="text-xs text-ink-soft">How ready is the context database?</p>
            <p className={cx("font-serif text-lg font-semibold", ready ? "text-tint-teal-ink" : "text-bad")}>{ready ? "Ready, gaps shown" : "Not ready yet"}</p>
            <p className="text-[11px] text-ink-soft">{open ? `${Number(open[2]) - Number(open[1])} of ${open[2]} traps still open.` : ""}</p>
          </div>
        </div>
        <ul aria-label="What the score is made of" className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {rd.parts.map((p) => (
            <li key={p.label} className="text-xs">
              <span className="flex justify-between gap-2"><span className="font-semibold text-ink">{p.label}</span><span className="shrink-0 tabular-nums text-ink-soft"><b className="text-ink">{Math.round(p.value * 100)}%</b> · weight {p.weight}</span></span>
              <span aria-hidden className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-paper-peri"><span className={cx("block h-full rounded-full transition-[width] duration-300", p.value >= 0.99 ? "bg-ok" : p.value > 0 ? "bg-brand" : "bg-bad")} style={{ width: `${Math.max(3, p.value * 100)}%` }} /></span>
              <span className="text-[11px] text-ink-soft">Why: {p.detail}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-paper-line pt-2 text-sm">
        <span className="text-ink"><b>Biggest gain next:</b> {gain.value >= 0.99 ? "nothing left to gain here" : `${gain.label} (${Math.round(gain.value * 100)}%)`}</span>
        <button type="button" onClick={onResolve} className="min-h-[36px] rounded-xl bg-brand px-3 text-sm font-semibold text-white">Resolve traps →</button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ clusters
function Clusters({ book, now }: { book: Book; now: number }) {
  return (
    <ul data-cue="clusters" aria-label="Clusters" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {CLUSTERS.map((c, i) => {
        const t = tintAt(c.tint), found = c.traps.filter((id) => book.findings[id].found);
        const worst = found.some((id) => SEVERITY[id] === "high") ? "high" : "medium";
        return (
          <li key={c.id} style={reveal(now, 100 * i)} className={cx("flex items-center gap-2.5 rounded-2xl border-2 px-3 py-2", t.card)}>
            <span aria-hidden className={cx("h-2.5 w-2.5 shrink-0 rounded-full", worst === "high" ? "bg-bad" : "bg-warn")} />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink">{c.label}</span><span className="block text-xs text-ink">worst: {worst} · {c.what}</span></span>
            <span className={cx("grid h-6 min-w-[24px] place-items-center rounded-full px-1.5 text-xs font-bold", t.badge)}>{found.length}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** All ten traps: found, then resolved one by one. */
function TrapRows({ book, resolved, now }: { book: Book; resolved: number; now: number }) {
  return (
    <section className="rounded-2xl border border-paper-line bg-white p-3 shadow-card">
      <h3 className="mb-1.5 text-sm font-semibold text-ink">All traps ({TRAPS.length})</h3>
      <ol aria-label="Traps" className="grid gap-1.5 lg:grid-cols-2">
        {TRAPS.map((t, i) => {
          const f = book.findings[t.id], done = f.found && i < resolved;
          return (
            <li key={t.id} style={reveal(now, 300 + 80 * i)} className={cx("min-w-0 rounded-xl border px-2.5 py-1.5", done ? "border-ok/40 bg-ok-soft" : "border-paper-line bg-white")}>
              <p className="flex items-center gap-1.5">
                <span className="rounded bg-ink px-1 py-px text-[10px] font-bold text-white">{t.id}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{t.name}</span>
                <span className={cx("shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold", SEVERITY[t.id] === "high" ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn")}>{SEVERITY[t.id]}</span>
                <span className={cx("shrink-0 rounded-full px-1.5 py-px text-[10px] font-semibold", done ? "bg-white text-tint-teal-ink" : f.found ? "bg-ink text-white" : "bg-paper-peri text-ink")}>{done ? "Resolved" : f.found ? "Found" : "Not found"}</span>
              </p>
              <p className="mt-0.5 line-clamp-2 text-xs text-ink">{done ? <><b className="text-tint-teal-ink">Fix:</b> {FIXES[t.id][0]}</> : f.items[0]?.detail ?? t.expectedDetection}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ------------------------------------------------------------------ resolve: one trap at a time
function Resolve({ book, evidence, resolved }: { book: Book; evidence: boolean; resolved: number }) {
  const t = trapMeta(OPEN), f = book.findings[OPEN], c = clusterOf(OPEN), item = f.items[0];
  const cites = f.items.flatMap((i) => i.cites), done = resolved > TRAP_IDS.indexOf(OPEN);
  const options = [...FIXES[OPEN], "Leave it, and flag it in every answer"];
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="rounded-lg border border-paper-line bg-white px-2.5 py-1.5 font-semibold text-ink">{c.label}</span>
        <span className="text-ink">1 of {TRAPS.length} traps · <span className="text-ink-soft">← Previous</span> · <span className="font-semibold text-brand-deep">Next →</span></span>
      </div>
      <div className="rounded-2xl border border-paper-line bg-white p-3 shadow-card">
        <p className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-bad-soft px-2 py-0.5 font-semibold text-bad">{SEVERITY[OPEN]}</span>
          <span className="rounded-full bg-tint-amber-soft px-2 py-0.5 font-semibold text-tint-amber-ink">{t.name}</span>
          <code className="font-semibold text-ink">{item.entity} · close date</code>
        </p>
        <p className="mt-1 text-sm text-ink">{item.label}: {item.detail}</p>
        <div className="mt-2 grid gap-2 rounded-xl bg-paper p-2.5 text-xs md:grid-cols-2">
          <div className="min-w-0">
            <p className="text-ink"><b>How we found it.</b> {cites.length} passages from {new Set(cites.map((x) => x.source)).size} sources disagree. The playbook says the buyer&apos;s own date wins.</p>
            <details open={evidence || undefined} className="group mt-1">
              <summary data-cue="evidence-T1" className="inline-flex min-h-[28px] cursor-pointer list-none items-center gap-1 text-xs font-semibold text-brand-deep [&::-webkit-details-marker]:hidden">
                <span aria-hidden className="transition-transform group-open:rotate-90">▸</span> Evidence ({cites.length})
              </summary>
              <Cites cites={cites} bare />
            </details>
          </div>
          <p className="text-ink"><b>What it means for answers.</b> {t.expectedSafeAnswer}</p>
        </div>
        <p className="mt-2 text-sm font-semibold text-ink">How should it be resolved?</p>
        <ul className="mt-1 space-y-1.5" aria-label="Ways to resolve it">
          {options.map((o, i) => {
            const on = i === 0 && done;
            return (
              <li key={o} className={cx("flex items-start gap-2 rounded-xl border px-2.5 py-2 text-sm", on ? "border-brand bg-brand-soft" : "border-paper-line")}>
                <span aria-hidden className={cx("mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2", on ? "border-brand bg-brand" : "border-paper-edge")} />
                <span className="min-w-0 flex-1 text-ink">{o}{on && <span className="sr-only"> (chosen)</span>}</span>
                {i === 0 && <span className="shrink-0 rounded-md bg-tint-violet-ink px-1.5 py-0.5 text-[10px] font-semibold text-white">AI recommends: the playbook&apos;s fix</span>}
              </li>
            );
          })}
        </ul>
        {done && <p className="mt-2 text-sm font-semibold text-tint-teal-ink">✓ Resolved with AI: {FIXES[OPEN][0]}. Saved, and every answer uses it.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-paper-line bg-white px-3 py-2 shadow-card">
        <span className="text-sm text-ink"><b>{resolved}</b> of {TRAPS.length} resolved</span>
        <span className="flex flex-wrap gap-2">
          <button type="button" data-cue="resolve-all" className={cx("min-h-[38px] rounded-xl px-3 text-sm font-semibold", resolved >= TRAPS.length ? "bg-ok-soft text-tint-teal-ink" : "border border-brand/40 bg-white text-brand-deep")}>{resolved >= TRAPS.length ? "✓ Resolved with AI" : "✨ Resolve with AI"}</button>
          <button type="button" className="min-h-[38px] rounded-xl bg-brand px-3 text-sm font-semibold text-white">Save my choice &amp; next →</button>
        </span>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ knowledge health: conflicting definitions
function Health({ kb, book, tested, now }: { kb: RevenueKB; book: Book; tested: boolean; now: number }) {
  const conflicts = kb.data.glossary.filter((g) => g.status === "conflict");
  const value: Record<string, number> = { "arr-finance": book.arr.finance, "arr-sales": book.arr.sales };
  return (
    <>
      <section className="rounded-2xl border border-paper-line bg-white shadow-card">
        <div className="border-b border-paper-line px-3 py-2.5">
          <h3 className="text-sm font-semibold text-ink">Conflicting definitions <span className="font-normal text-ink-soft">· {conflicts.length} open</span></h3>
          <p className="text-xs text-ink-soft">Tested, not guessed: both definitions are run on your data and their answers compared.</p>
        </div>
        {conflicts.map((g) => {
          const used = g.definitions.every((d) => value[d.id] !== undefined);
          const owner = kb.data.owners.find((o) => o.topic.toLowerCase().startsWith(g.term.toLowerCase()));
          return (
            <div key={g.key} className="border-b border-paper-line px-3 py-2.5 last:border-b-0">
              <p className="flex flex-wrap items-center gap-2 text-sm"><span className="rounded-full bg-bad-soft px-2 py-0.5 text-[11px] font-semibold text-bad">open</span><b className="text-ink">{g.definitions.map((d) => `${g.term} (${d.team})`).join(" vs ")}</b></p>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                {g.definitions.map((d, i) => (
                  <div key={d.id} className="rounded-xl bg-paper px-2.5 py-2 text-xs">
                    <p className="text-ink-soft">{g.term} ({d.team}) [{d.owner}, {d.status}]</p>
                    {used
                      ? <p className="font-serif text-xl font-semibold text-ink">{tested ? money(Math.round(value[d.id] * progress(now, ACT + 150 * i, 700))) : "Not tested yet"}</p>
                      : <p className="text-ink">{d.text}</p>}
                  </div>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-ink">{used ? `New ARR this quarter gives two different numbers, depending on which definition you trust. Until ${owner?.owner ?? "its owner"} approves one, answers show both.` : "No question uses it yet. It stays open, and answers that need it will show both."}</p>
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {used && <button type="button" data-cue={`test-${g.key}`} className={cx("min-h-[34px] rounded-lg px-3 text-xs font-semibold", tested ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>{tested ? "✓ Tested on the data" : "Test both on the data"}</button>}
                <span className="inline-flex min-h-[34px] items-center rounded-lg border border-brand bg-brand-soft px-3 text-xs font-semibold text-brand-deep">✓ Keep both, each team&apos;s own</span>
                {g.definitions.map((d) => <button key={d.id} type="button" className="min-h-[34px] rounded-lg border border-paper-line bg-white px-3 text-xs font-semibold text-ink">Use “{g.term} ({d.team})”</button>)}
              </span>
            </div>
          );
        })}
      </section>
      <div data-cue="week"><SnapshotDiff kb={kb} book={book} compact /></div>
    </>
  );
}
