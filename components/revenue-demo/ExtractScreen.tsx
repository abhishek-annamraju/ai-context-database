"use client";
/**
 * Step 4 · Tag & extract, shaped like the app's Step 4: pick sources and press Extract, then the
 * ten KPIs for what it produced, the fragments filed under the six areas, and the knowledge graph
 * explored from a search. Every number is counted from Keyline's records.
 */
import { useMemo } from "react";
import { cx, progress, reveal, useSceneTime } from "@/components/demo-player/clock";
import { ACT } from "@/lib/demos/player";
import type { Book } from "@/lib/demos/revenue/book";
import { SOURCES } from "@/lib/demos/revenue/data";
import { cite, type RevenueKB } from "@/lib/demos/revenue/kb";
import type { Role } from "@/lib/demos/revenue/roles";
import { day } from "@/lib/demos/revenue/rules";
import { GRAPH_SEARCH, SEARCH_MS, STEP_SCENES, type RSceneId } from "@/lib/demos/revenue/script";
import { AREAS, areaOf, explore, extractKpis, graphSearch, kindOf, modelMap, type GraphEdge, type Kpi } from "@/lib/demos/revenue/steps";
import { FAMILIES } from "@/lib/model/types";
import { color } from "@/lib/theme";
import { tintAt } from "@/lib/tints";
import { Head } from "./AppParts";
import { Chip, Trust, sourceName } from "./parts";

/** The fragments Step 4 shows first, and the words each one keeps. */
const KEY_FACTS: { passage: string; quote?: string; cue?: string }[] = [
  { passage: "call_transcripts:CALL-01@00:04:45", cue: "fact-close" },
  { passage: "crm_opportunities:OPP-102", quote: "Economic buyer: blank." },
  { passage: "contracts:CTR-TESSARO-2025" },
  { passage: "email_threads:EM-08-1" },
];
const READ_MS = 9;

export function ExtractScreen({ scene, kb, book, persona, onWhy }: { scene: RSceneId; kb: RevenueKB; book: Book; persona: Role; onWhy: () => void }) {
  const at = useSceneTime(STEP_SCENES[4], scene);
  const a = at("x-run"), d = at("x-graph");
  const total = kb.passages.length;
  const read = a === Infinity ? total : Math.max(0, Math.min(total, Math.floor((a - ACT) / READ_MS)));
  const done = read >= total;
  // What extraction produced appears as soon as it finishes, and counts up from there.
  const since = a === Infinity ? Infinity : a - (ACT + total * READ_MS);
  const kpis = useMemo(() => extractKpis(kb, book, SOURCES, persona), [kb, book, persona]);
  return (
    <div className="flex flex-col gap-3">
      <Head n={4} sub="Each record becomes small typed fragments, each with a source, a date and a trust grade." todo="Choose sources and press Extract." onWhy={onWhy} />
      <section className="rounded-2xl border border-paper-line bg-white p-3 shadow-card lg:p-4">
        <h3 className="font-serif text-base font-semibold text-ink lg:text-lg">Extract fragments from sources</h3>
        <ul aria-label="Sources to extract" className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
          {SOURCES.map((s) => {
            const n = kb.passages.filter((p) => p.source === s.id).length, before = kb.passages.findIndex((p) => p.source === s.id);
            const ok = read >= before + n;
            return (
              <li key={s.id} className="flex items-center gap-2 text-sm text-ink">
                <span aria-hidden className="grid h-4 w-4 shrink-0 place-items-center rounded border border-brand bg-brand text-[10px] font-bold text-white">✓</span>
                <span className="min-w-0 flex-1 truncate"><span className="sr-only">Selected: </span>{s.title}</span>
                {ok && a !== -Infinity && <span className="shrink-0 text-[11px] text-tint-teal-ink">{n} fragments</span>}
              </li>
            );
          })}
        </ul>
        <p className="mt-2 flex items-center gap-2 text-xs text-ink-soft"><span aria-hidden className="h-4 w-4 rounded border border-paper-edge" />Use AI for extraction (needs an API key; offline rules are used)</p>
        <button type="button" data-cue="extract" className={cx("mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold", done ? "bg-ok-soft text-tint-teal-ink" : "bg-brand text-white")}>
          {done ? `✓ ${total} fragments from ${SOURCES.length} sources` : a >= ACT ? `Extracting… ${read}/${total}` : "Extract"}
        </button>
      </section>
      {done && (
        <>
          <Kpis kpis={kpis} now={since} />
          <Fragments kb={kb} now={since} />
          <Explorer kb={kb} book={book} now={d} />
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ what extraction produced
function Kpis({ kpis, now }: { kpis: Kpi[]; now: number }) {
  return (
    <section aria-labelledby="kpi-h" className="flex flex-col gap-2">
      <h3 id="kpi-h" className="font-serif text-lg font-semibold text-ink">What extraction produced</h3>
      <ul data-cue="kpis" aria-label="Extraction KPIs" className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {kpis.map((k, i) => {
          const t = tintAt(k.tint), num = /^[\d,]+$/.test(k.value) ? Number(k.value.replace(/,/g, "")) : null;
          return (
            <li key={k.n} style={reveal(now, 80 * i)} className="flex min-w-0 flex-col rounded-2xl border border-paper-line bg-white p-2.5 shadow-card">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink"><span aria-hidden className={cx("grid h-5 w-5 shrink-0 place-items-center rounded text-[10px] font-bold", t.tile)}>{k.n}</span>{k.title}</p>
              <p className="mt-0.5 font-serif text-2xl font-semibold tabular-nums text-ink">{num === null ? k.value : Math.round(num * progress(now, 120 + 80 * i, 700)).toLocaleString("en-US")}{k.unit && <span className="ml-1 font-sans text-xs font-medium text-ink-soft">{k.unit}</span>}</p>
              <p className="text-[11px] text-ink-soft">{k.meaning}</p>
              {k.rows.length > 0 && <dl className="mt-1 space-y-0.5 border-t border-paper-line pt-1 text-[11px]">{k.rows.map(([l, v]) => <div key={l} className="flex justify-between gap-2"><dt className="min-w-0 truncate text-ink-soft">{l}</dt><dd className="font-semibold tabular-nums text-ink">{v}</dd></div>)}</dl>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ extracted information
function Fragments({ kb, now }: { kb: RevenueKB; now: number }) {
  const counts = AREAS.map((x) => [x, kb.passages.filter((p) => areaOf(p) === x).length] as const);
  return (
    <section className="rounded-2xl border border-paper-line bg-white shadow-card">
      <div className="border-b border-paper-line px-3 py-2.5">
        <h3 className="font-serif text-lg font-semibold text-ink">Extracted information</h3>
        <p className="text-xs text-ink-soft">Each fragment, filed under one of the context database&apos;s six areas.</p>
      </div>
      <div className="flex flex-col gap-2 p-3">
        <p className="flex flex-wrap gap-1.5" aria-label="Areas">
          <span className="rounded-full bg-brand px-2.5 py-1 text-xs font-semibold text-white">All {kb.passages.length}</span>
          {counts.map(([x, n]) => <span key={x} className="rounded-full border border-paper-line px-2.5 py-1 text-xs text-ink">{FAMILIES[x].label} {n}</span>)}
        </p>
        <ul aria-label="Fragments" className="grid gap-2 md:grid-cols-2">
          {KEY_FACTS.map((f, k) => {
            const p = kb.byId.get(f.passage)!, q = cite(kb, p.id, f.quote);
            return (
              <li key={f.passage} data-cue={f.cue} style={reveal(now, k === 0 ? 0 : 250 * k)} className="flex min-w-0 flex-col gap-1 rounded-xl border border-paper-line p-2.5 text-xs">
                <p className="flex flex-wrap items-center justify-between gap-1"><span className="rounded-full bg-tint-violet-soft px-2 py-0.5 font-semibold text-tint-violet-ink">{kindOf(p)}</span><span className="text-ink-soft">{sourceName(p.source)} · <code className="break-all">{p.ref}</code></span></p>
                <p className="text-sm font-semibold text-ink">{p.title}</p>
                <q className="break-words text-ink">{q.quote}</q>
                <p className="flex flex-wrap gap-1">{p.topics.map((t) => <Chip key={t} tone="cyan">{t.replace("-", " ")}</Chip>)}</p>
                <p className="flex flex-wrap items-center justify-between gap-1 text-ink-soft"><span>Filed under {FAMILIES[areaOf(p)].label}</span><span className="flex items-center gap-1.5"><Trust grade={p.trust} />{day(p.date)}</span></p>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-ink-soft">Showing 4 of {kb.passages.length}. Refine the knowledge itself in Step 2.</p>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ knowledge graph
const EDGE: Record<GraphEdge["kind"], { stroke: string; dash?: string; ink: string }> = {
  "conflicts with": { stroke: color.bad.DEFAULT, dash: "6 4", ink: color.bad.DEFAULT },
  "belongs to": { stroke: color.tint.teal.solid, ink: color.tint.teal.ink },
  "owned by": { stroke: color.tint.amber.solid, ink: color.tint.amber.ink },
  "mentioned in": { stroke: color.brand.DEFAULT, ink: color.brand.deep },
};
const NODE: Record<string, { fill: string; line: string }> = {
  deal: { fill: color.tint.rose.soft, line: color.tint.rose.solid }, account: { fill: color.tint.teal.soft, line: color.tint.teal.solid },
  person: { fill: color.tint.amber.soft, line: color.tint.amber.solid }, passage: { fill: color.tint.indigo.soft, line: color.tint.indigo.solid },
};
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function Explorer({ kb, book, now }: { kb: RevenueKB; book: Book; now: number }) {
  const typed = now === Infinity ? GRAPH_SEARCH.length : Math.max(0, Math.min(GRAPH_SEARCH.length, Math.floor((now - ACT - 300) / SEARCH_MS)));
  const found = typed === GRAPH_SEARCH.length;
  const start = ACT + 300 + GRAPH_SEARCH.length * SEARCH_MS + 200;
  const hit = useMemo(() => graphSearch(book, GRAPH_SEARCH), [book]);
  const g = useMemo(() => (hit ? explore(kb, book, hit.opp.id) : null), [kb, book, hit]);
  const top = useMemo(() => modelMap(kb).top.slice(0, 3), [kb]);
  const dups = book.deals.filter((x) => x.dupOf);
  const arr = kb.data.glossary.find((x) => x.status === "conflict")!;
  const cx0 = 320, cy0 = 170;
  return (
    <section className="rounded-2xl border border-paper-line bg-white shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-paper-line px-3 py-2.5">
        <h3 className="mr-auto font-serif text-lg font-semibold text-ink">Knowledge graph</h3>
        <div data-cue="graph-search" className="order-last flex h-10 w-full items-center gap-2 rounded-xl border border-paper-edge bg-white px-3 text-sm text-ink sm:order-none sm:w-auto sm:min-w-[14rem] sm:max-w-xs sm:flex-1">
          <span aria-hidden>🔎</span>
          {typed ? <span>{GRAPH_SEARCH.slice(0, typed)}</span> : <span className="text-ink-soft">Find a deal, account or person…</span>}
          {now !== -Infinity && !found && <span aria-hidden className="h-[1.1em] w-[2px] bg-ink animate-demo-caret" />}
        </div>
        <span className="inline-flex rounded-xl border border-paper-line p-0.5 text-xs font-semibold"><span className="rounded-lg bg-brand px-2.5 py-1.5 text-white">Graph</span><span className="px-2.5 py-1.5 text-ink">List</span></span>
      </div>
      {!found || !g ? (
        <div className="grid gap-3 p-3 text-xs sm:grid-cols-3">
          <p className="text-sm text-ink sm:col-span-3">Select an item to explore how it connects to other knowledge.</p>
          {[
            ["Unresolved conflicts", [...dups.slice(0, 1).map((x) => `${x.opp.name.split(":")[0]} vs ${x.dupOf}`), ...arr.definitions.map((x) => `${arr.term} (${x.team})`)]],
            ["Most connected", top.map((x) => x.label)],
            ["Key definitions", kb.data.glossary.filter((x) => x.status === "approved").map((x) => x.term)],
          ].map(([h, xs]) => (
            <div key={h as string}>
              <p className="mb-1 font-bold uppercase tracking-wider text-ink-soft">{h as string}</p>
              <p className="flex flex-wrap gap-1">{(xs as string[]).map((x) => <span key={x} className="rounded-full border border-paper-line px-2.5 py-1 text-ink">{x}</span>)}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid lg:grid-cols-[1.5fr_1fr]">
          <figure className="border-b border-paper-line p-1 lg:border-b-0 lg:border-r">
            <svg viewBox="0 0 640 340" className="h-auto w-full" role="img" aria-label={`${g.center.label}: ${g.edges.map((e) => `${e.kind} ${e.node.label}`).join("; ")}`}>
              {g.edges.map((e, k) => {
                // Evenly round the centre, starting top right, so no edge runs straight through a label.
                const ang = -Math.PI / 3 + (2 * Math.PI * k) / g.edges.length, cos = Math.cos(ang), x = cx0 + cos * 165, y = cy0 + Math.sin(ang) * 125;
                const p = progress(now, start + 140 * k, 400), s = EDGE[e.kind], n = NODE[e.node.kind];
                const mx = cx0 + (x - cx0) * 0.55, my = cy0 + (y - cy0) * 0.55, w = e.kind.length * 6 + 14;
                const side = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle", lx = x + (side === "start" ? 20 : side === "end" ? -20 : 0), ly = side === "middle" ? y + (y > cy0 ? 30 : -22) : y + 4;
                return (
                  <g key={e.node.id} style={{ opacity: 0.1 + 0.9 * p }}>
                    <line x1={cx0} y1={cy0} x2={x} y2={y} stroke={s.stroke} strokeWidth={2.2} strokeDasharray={s.dash} />
                    <rect x={mx - w / 2} y={my - 9} width={w} height={18} rx={9} fill="#fff" stroke={s.stroke} />
                    <text x={mx} y={my + 4} textAnchor="middle" fontSize={10} fontWeight={600} fill={s.ink}>{e.kind}</text>
                    <circle cx={x} cy={y} r={15} fill={n.fill} stroke={n.line} strokeWidth={2} />
                    <text x={lx} y={ly} textAnchor={side} fontSize={11} fill={color.ink.DEFAULT}>{cut(e.node.label, 23)}</text>
                  </g>
                );
              })}
              <circle cx={cx0} cy={cy0} r={22} fill={color.brand.DEFAULT} />
              <text x={cx0} y={cy0 + 5} textAnchor="middle" fontSize={15} fill="#fff">★</text>
              <rect x={cx0 - 110} y={cy0 + 27} width={220} height={20} rx={10} fill="#fff" stroke={color.paper.line} />
              <text x={cx0} y={cy0 + 41} textAnchor="middle" fontSize={12} fontWeight={700} fill={color.ink.DEFAULT}>{cut(g.center.label, 32)}</text>
            </svg>
          </figure>
          <div className="min-w-0 space-y-1.5 p-3 text-xs">
            <p className="flex gap-1.5"><span className="rounded-full bg-tint-rose-soft px-2 py-0.5 font-semibold text-tint-rose-ink">deal</span><Trust grade={g.center.trust} /></p>
            <p className="font-serif text-base font-semibold text-ink">{g.center.label}</p>
            <q className="block break-words text-ink">{g.center.cite.quote}</q>
            <p className="text-ink-soft">From <b className="text-ink">{sourceName(g.center.cite.source)}</b> · owner {g.center.owner} · {day(g.center.cite.date)}</p>
            <p className="pt-1 text-sm font-semibold text-ink">Connections ({g.edges.length})</p>
            {(Object.keys(EDGE) as GraphEdge["kind"][]).map((kind) => {
              const xs = g.edges.filter((e) => e.kind === kind);
              return xs.length ? (
                <div key={kind}>
                  <p className="font-bold uppercase tracking-wider" style={{ color: EDGE[kind].ink }}>{kind} ({xs.length})</p>
                  <ul>{xs.map((e) => <li key={e.node.id} className="truncate text-ink">→ {e.node.label}</li>)}</ul>
                </div>
              ) : null;
            })}
            <p className="text-ink-soft" style={reveal(now, start + 900)}>{g.edges.filter((e) => e.kind === "conflicts with").length} duplicates of {g.center.id}: count it once.</p>
          </div>
        </div>
      )}
    </section>
  );
}
