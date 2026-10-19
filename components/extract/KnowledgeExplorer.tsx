"use client";
/**
 * Explore the extracted knowledge one step at a time. Start from a search or a suggested
 * item, see its direct connections, expand or collapse on purpose, follow a relationship,
 * and go back. The whole graph is never drawn at once; every relationship is still one
 * search or one list row away.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { Badge, Button, cx } from "@/components/ui";
import type { Fragment, Link } from "@/lib/engine/types";
import { DEPENDENCIES, EMPTY, PRIORITY, RELATION, buildGraph, collapse, expand, expandLevel, hiddenNeighbours, isolated, neighbours, relationLabel, select, startAt, suggestions, type XEdge, type XGraph, type XState } from "@/lib/extract/explore";

const CAP = 8;
const KIND_STYLE: Record<string, { stroke: string; dash?: string }> = {
  conflicts_with: { stroke: "#D93A4A", dash: "6 4" }, supersedes: { stroke: "#64708B", dash: "2 4" }, branch_of: { stroke: "#7C4DFF" }, co_used: { stroke: "#0E9ACB", dash: "1 5" },
  derived_from: { stroke: "#4F46E5" }, defines: { stroke: "#0F9B78" }, applies_to: { stroke: "#D97F00" }, filed_under: { stroke: "#9AA3BC", dash: "4 4" }, from_document: { stroke: "#9AA3BC", dash: "4 4" },
};
const TYPE_FILL: Record<string, string> = { definition: "#E4E6FF", rule: "#FFEFD3", exception: "#FFE4EC", mapping: "#DDF4FC", value_set: "#DAF5EC", tribal_fact: "#EEE6FF", learned_rule: "#FFEFD3" };
const TYPE_LINE: Record<string, string> = { definition: "#4F46E5", rule: "#D97F00", exception: "#E0457A", mapping: "#0E9ACB", value_set: "#0F9B78", tribal_fact: "#7C4DFF", learned_rule: "#D97F00" };
const short = (s: string, n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function KnowledgeExplorer({ fragments, links, documents, filing, initial, onOpen, jump }: {
  fragments: Fragment[]; links: Link[]; documents: { id: string; title: string }[]; filing?: Record<string, { id: string; name: string } | null>;
  initial?: string | null; onOpen?: (id: string) => void;
  /** Re-centre on an item from elsewhere on the page (a new `n` each time). */
  jump?: { id: string; n: number } | null;
}) {
  const [showDocs, setShowDocs] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const g = useMemo(() => buildGraph(fragments, links, { documents: showDocs ? documents : undefined, filing: showItems ? filing : undefined }), [fragments, links, documents, filing, showDocs, showItems]);
  const allKinds = useMemo(() => PRIORITY.filter((k) => g.edges.some((e) => e.kind === k)), [g]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [only, setOnly] = useState<"all" | "conflicts" | "dependencies">("all");
  const kinds = useMemo(() => new Set(allKinds.filter((k) => !off.has(k) && (only === "all" || (only === "conflicts" ? k === "conflicts_with" : DEPENDENCIES.has(k))))), [allKinds, off, only]);
  const [s, setS] = useState<XState>(EMPTY);
  const [hist, setHist] = useState<XState[]>([]);
  const [edge, setEdge] = useState<XEdge | null>(null);
  const [mode, setMode] = useState<"graph" | "list">("graph");
  const [notice, setNotice] = useState<string | null>(null);
  const go = (next: XState, note?: string) => { setHist((h) => [...h.slice(-30), s]); setS(next); setEdge(null); setNotice(note ?? null); };

  // Arriving from a specific fragment: start there instead of the start screen.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !initial || !g.nodes.has(initial)) return;
    started.current = true;
    setS(startAt(g, initial, CAP, kinds));
  }, [initial, g, kinds]);

  useEffect(() => {
    if (!jump || !g.nodes.has(jump.id)) return;
    setMode("graph");
    go(startAt(g, jump.id, CAP, kinds));
    document.getElementById("kg-h")?.scrollIntoView({ block: "start" });
  }, [jump?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (id: string) => {
    if (!s.center) return go(startAt(g, id, CAP, kinds));
    if (s.visible.includes(id)) return go(select(g, s, id));
    // A distant item: say so, and start a new exploration from it.
    go(startAt(g, id, CAP, kinds), `Moved to "${g.nodes.get(id)?.label}", which isn't connected to what you were looking at.`);
  };
  const follow = (id: string) => go(select(g, s.visible.includes(id) ? s : expand(g, s, s.selected ?? s.center!, { only: [id], cap: 1, kinds: undefined }), id));

  if (!g.edges.length && !fragments.length) return <p className="rounded-2xl border border-dashed border-paper-edge bg-paper p-5 text-sm text-ink">No extracted knowledge yet. Extract documents to explore how it connects.</p>;

  return (
    <section aria-labelledby="kg-h" className="scroll-mt-24 rounded-2xl border border-paper-line bg-white shadow-card">
      <header className="flex flex-wrap items-center gap-2 border-b border-paper-line px-4 py-3">
        <h2 id="kg-h" className="mr-auto font-serif text-xl font-semibold text-ink">Knowledge graph</h2>
        <Search g={g} onPick={open} />
        <div role="group" aria-label="View" className="inline-flex rounded-lg border border-paper-edge p-0.5">
          {(["graph", "list"] as const).map((m) => <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={cx("min-h-[34px] rounded-md px-3 text-sm font-medium capitalize", mode === m ? "bg-brand text-white" : "text-ink hover:bg-paper")}>{m}</button>)}
        </div>
        <Filters allKinds={allKinds} off={off} setOff={setOff} only={only} setOnly={setOnly} showDocs={showDocs} setShowDocs={setShowDocs} showItems={showItems} setShowItems={setShowItems} isolatedIds={isolated(g)} g={g} onPick={open} />
      </header>

      {mode === "list" ? (
        <ListView g={g} kinds={kinds} onEdge={(e) => { setEdge(e); }} onExplore={(e) => { setMode("graph"); go(select(g, startAt(g, e.src, CAP, kinds), e.src)); setEdge(e); }} selected={edge} fragments={fragments} documents={documents} />
      ) : !s.center ? (
        <Start g={g} onPick={open} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 border-b border-paper-line px-4 py-2 text-sm">
            <Button variant="ghost" disabled={!hist.length} onClick={() => { setS(hist[hist.length - 1]); setHist((h) => h.slice(0, -1)); setEdge(null); }}>← Back</Button>
            <Button variant="ghost" onClick={() => go(EMPTY)}>Reset</Button>
            {s.selected && s.selected !== s.center && <Button variant="ghost" onClick={() => go(startAt(g, s.selected!, CAP, kinds))}>Centre on selected</Button>}
            <nav aria-label="Exploration trail" className="ml-auto flex min-w-0 flex-wrap items-center gap-1 text-xs">
              {s.trail.map((id, i) => (
                <span key={id} className="flex items-center gap-1">
                  {i > 0 && <span aria-hidden className="text-ink-soft">→</span>}
                  <button onClick={() => go(select(g, s, id))} aria-current={id === s.selected ? "true" : undefined} className={cx("max-w-[180px] truncate rounded-md px-1.5 py-0.5", id === s.selected ? "bg-brand-soft font-semibold text-brand-deep" : "text-ink hover:bg-paper")} title={g.nodes.get(id)?.label}>{g.nodes.get(id)?.label}</button>
                </span>
              ))}
            </nav>
          </div>
          {notice && <p role="status" className="border-b border-paper-line bg-tint-amber-soft px-4 py-2 text-sm text-ink">{notice}</p>}
          <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
            <Canvas g={g} s={s} kinds={kinds} edge={edge}
              onSelect={(id) => go(select(g, s, id))}
              onExpand={(id) => go(expand(g, s, id, { cap: CAP, kinds }))}
              onCollapse={(id) => go(collapse(s, id))}
              onEdge={setEdge} />
            <aside className="border-t border-paper-line p-4 lg:border-l lg:border-t-0" aria-live="polite">
              {edge ? <EdgePanel g={g} e={edge} fragments={fragments} documents={documents} onFollow={(id) => follow(id)} onClose={() => setEdge(null)} />
                : s.selected ? <NodePanel g={g} s={s} kinds={kinds} id={s.selected} fragments={fragments} documents={documents} filing={filing} onOpen={onOpen}
                  onExpand={(id, only) => go(expand(g, s, id, { cap: only ? only.length : CAP, kinds, only }))}
                  onCollapse={(id) => go(collapse(s, id))}
                  onLevel={(id) => go(expandLevel(g, s, id, 4, kinds))}
                  onFollow={follow} onEdge={setEdge} /> : null}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

function Search({ g, onPick }: { g: XGraph; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const hits = q.trim().length > 1 ? [...g.nodes.values()].filter((n) => `${n.label} ${n.detail ?? ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor="kg-search" className="sr-only">Find a concept, rule, metric, or entity</label>
      <input id="kg-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a concept, rule, metric, or entity…" className="min-h-[38px] w-full rounded-lg border border-paper-edge bg-white px-3 text-sm text-ink placeholder:text-ink-faint" />
      {q.trim().length > 1 && (
        <ul className="absolute z-20 mt-1 w-full rounded-xl border border-paper-line bg-white p-1 shadow-lift" role="listbox" aria-label="Search results">
          {hits.length ? hits.map((h) => (
            <li key={h.id}><button role="option" aria-selected={false} onClick={() => { setQ(""); onPick(h.id); }} className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-soft"><span className="truncate text-ink">{h.label}</span><span className="shrink-0 text-xs text-ink-soft">{h.kind === "fragment" ? h.type?.replace(/_/g, " ") : h.kind}</span></button></li>
          )) : <li className="px-3 py-2 text-sm text-ink-soft">Nothing matches “{q}”.</li>}
        </ul>
      )}
    </div>
  );
}

function Start({ g, onPick }: { g: XGraph; onPick: (id: string) => void }) {
  const sg = suggestions(g);
  const Group = ({ title, ids }: { title: string; ids: string[] }) => ids.length ? (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{title}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">{ids.map((id) => <li key={id}><button onClick={() => onPick(id)} className="rounded-full border border-paper-line bg-white px-3 py-1.5 text-sm text-ink hover:border-brand/40 hover:bg-brand-soft">{g.nodes.get(id)?.label}</button></li>)}</ul>
    </div>
  ) : null;
  const hub = sg.connected[0];
  return (
    <div className="space-y-5 p-6">
      <p className="text-ink">Select an item to explore how it connects to other knowledge.</p>
      {hub ? <Button variant="primary" onClick={() => onPick(hub)}>Explore key connections</Button> : <p className="text-sm text-ink-soft">No relationships between the extracted pieces yet.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <Group title="Unresolved conflicts" ids={sg.conflicts} />
        <Group title="Most connected" ids={sg.connected} />
        <Group title="Key definitions" ids={sg.definitions} />
      </div>
    </div>
  );
}

function Filters({ allKinds, off, setOff, only, setOnly, showDocs, setShowDocs, showItems, setShowItems, isolatedIds, g, onPick }: {
  allKinds: string[]; off: Set<string>; setOff: (s: Set<string>) => void; only: "all" | "conflicts" | "dependencies"; setOnly: (o: "all" | "conflicts" | "dependencies") => void;
  showDocs: boolean; setShowDocs: (b: boolean) => void; showItems: boolean; setShowItems: (b: boolean) => void; isolatedIds: string[]; g: XGraph; onPick: (id: string) => void;
}) {
  const active = off.size + (only !== "all" ? 1 : 0) + (showDocs ? 1 : 0) + (showItems ? 1 : 0);
  return (
    <details className="relative">
      <summary className="inline-flex min-h-[38px] cursor-pointer list-none items-center gap-1 rounded-lg border border-paper-edge px-3 text-sm font-medium text-ink hover:bg-paper">Filters{active ? <span className="rounded-full bg-brand px-1.5 text-xs text-white">{active}</span> : null}</summary>
      <div className="absolute right-0 z-30 mt-2 w-[min(340px,90vw)] space-y-4 rounded-2xl border border-paper-line bg-white p-4 shadow-lift">
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Show</legend>
          {([["all", "All relationships"], ["conflicts", "Only conflicts"], ["dependencies", "Only dependencies and derivations"]] as const).map(([v, l]) => (
            <label key={v} className="mt-1 flex items-center gap-2 text-sm text-ink"><input type="radio" name="kg-only" checked={only === v} onChange={() => setOnly(v)} className="accent-brand" />{l}</label>
          ))}
        </fieldset>
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Relationship types</legend>
          <ul className="mt-1 space-y-1">
            {allKinds.map((k) => (
              <li key={k}><label className="flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={!off.has(k)} onChange={(e) => { const n = new Set(off); if (e.target.checked) n.delete(k); else n.add(k); setOff(n); }} className="accent-brand" />
                <svg width="26" height="8" aria-hidden><line x1="1" y1="4" x2="25" y2="4" stroke={KIND_STYLE[k]?.stroke ?? "#9AA3BC"} strokeWidth="2.5" strokeDasharray={KIND_STYLE[k]?.dash} /></svg>
                {relationLabel(k)}
              </label></li>
            ))}
          </ul>
        </fieldset>
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Layers</legend>
          <label className="mt-1 flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={showDocs} onChange={(e) => setShowDocs(e.target.checked)} className="accent-brand" />Source documents</label>
          <label className="mt-1 flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={showItems} onChange={(e) => setShowItems(e.target.checked)} className="accent-brand" />Context database items</label>
        </fieldset>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Not connected to anything ({isolatedIds.length})</div>
          {isolatedIds.length ? <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto text-sm">{isolatedIds.map((id) => <li key={id}><button onClick={() => onPick(id)} className="text-left text-brand-deep hover:underline">{g.nodes.get(id)?.label}</button></li>)}</ul> : <p className="mt-1 text-sm text-ink-soft">Everything is connected.</p>}
        </div>
      </div>
    </details>
  );
}

const W = 900, H = 520;
function Canvas({ g, s, kinds, edge, onSelect, onExpand, onCollapse, onEdge }: { g: XGraph; s: XState; kinds: Set<string>; edge: XEdge | null; onSelect: (id: string) => void; onExpand: (id: string) => void; onCollapse: (id: string) => void; onEdge: (e: XEdge) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  // Fit to the canvas's real shape, so nothing is letterboxed and the neighbourhood fills it.
  const fitTo = (ids: string[]) => {
    const box = svg.current?.getBoundingClientRect();
    const aspect = box && box.height ? box.width / box.height : W / H;
    const ps = ids.map((id) => s.pos[id]).filter(Boolean);
    if (!ps.length) return { x: -200 * aspect, y: -200, w: 400 * aspect, h: 400 };
    const [x0, x1, y0, y1] = [Math.min(...ps.map((p) => p.x)) - 110, Math.max(...ps.map((p) => p.x)) + 110, Math.min(...ps.map((p) => p.y)) - 60, Math.max(...ps.map((p) => p.y)) + 70];
    let w = Math.max(x1 - x0, 380), h = Math.max(y1 - y0, 300);
    if (w / h > aspect) h = w / aspect; else w = h * aspect;
    return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  };
  const [vb, setVb] = useState(() => fitTo(s.visible));
  useEffect(() => setVb(fitTo(s.visible)), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Grow the view only when new nodes fall outside it; never zoom out on every click.
  useEffect(() => {
    setVb((v) => {
      const out = s.visible.some((id) => { const p = s.pos[id]; return p && (p.x < v.x + 60 || p.x > v.x + v.w - 60 || p.y < v.y + 30 || p.y > v.y + v.h - 50); });
      return out ? fitTo(s.visible) : v;
    });
  }, [s.visible.length, s.center]); // eslint-disable-line react-hooks/exhaustive-deps
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const down = (e: RPointerEvent) => { if ((e.target as Element).closest("[data-hit]")) return; drag.current = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; (e.currentTarget as Element).setPointerCapture(e.pointerId); };
  const move = (e: RPointerEvent) => { if (!drag.current || !svg.current) return; const k = vb.w / svg.current.getBoundingClientRect().width; setVb((v) => ({ ...v, x: drag.current!.vx - (e.clientX - drag.current!.x) * k, y: drag.current!.vy - (e.clientY - drag.current!.y) * k })); };
  const zoom = (f: number) => setVb((v) => { const w = Math.min(W * 4, Math.max(W / 3, v.w * f)), h = (w / v.w) * v.h; return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h }; });
  const vis = new Set(s.visible);
  const edges = g.edges.filter((e) => vis.has(e.src) && vis.has(e.dst) && kinds.has(e.kind));
  const touches = (e: XEdge) => e.src === s.selected || e.dst === s.selected;

  return (
    <figure className="relative min-w-0">
      <div className="absolute right-2 top-2 z-10 flex gap-1">
        <button onClick={() => zoom(0.8)} aria-label="Zoom in" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line bg-white text-lg text-ink shadow-sm hover:bg-brand-soft">+</button>
        <button onClick={() => zoom(1.25)} aria-label="Zoom out" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line bg-white text-lg text-ink shadow-sm hover:bg-brand-soft">−</button>
        <button onClick={() => setVb(fitTo(s.visible))} className="h-9 rounded-lg border border-paper-line bg-white px-2 text-xs font-medium text-ink shadow-sm hover:bg-brand-soft">Fit</button>
      </div>
      <svg ref={svg} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role="group" aria-label={`Knowledge graph around ${g.nodes.get(s.center!)?.label}: ${s.visible.length} items shown`} className="h-[420px] w-full touch-none select-none sm:h-[520px]"
        onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} onWheel={(e) => zoom(e.deltaY > 0 ? 1.1 : 0.9)}>
        <defs>
          <marker id="kg-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#9AA3BC" /></marker>
        </defs>
        {edges.map((e, i) => {
          const a = s.pos[e.src], b = s.pos[e.dst];
          if (!a || !b) return null;
          const st = KIND_STYLE[e.kind] ?? { stroke: "#9AA3BC" };
          const lit = touches(e) || (edge && edge.src === e.src && edge.dst === e.dst && edge.kind === e.kind);
          const ang = Math.atan2(b.y - a.y, b.x - a.x), r = 24;
          const x1 = a.x + Math.cos(ang) * r, y1 = a.y + Math.sin(ang) * r, x2 = b.x - Math.cos(ang) * (r + 3), y2 = b.y - Math.sin(ang) * (r + 3);
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, text = relationLabel(e.kind);
          return (
            <g key={i} opacity={s.selected && !lit ? 0.35 : 1}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={st.stroke} strokeWidth={lit ? 2.6 : 1.6} strokeDasharray={st.dash} markerEnd="url(#kg-arrow)" />
              <line data-hit x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} className="cursor-pointer" onClick={() => onEdge(e)}><title>{`${g.nodes.get(e.src)?.label} ${text} ${g.nodes.get(e.dst)?.label}`}</title></line>
              {lit && (
                <g transform={`translate(${mx} ${my})`} className="pointer-events-none">
                  <rect x={-text.length * 3.3 - 7} y={-10} width={text.length * 6.6 + 14} height={20} rx={10} fill="#fff" stroke={st.stroke} />
                  <text y={4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#171A35">{text}</text>
                </g>
              )}
            </g>
          );
        })}
        {s.visible.map((id) => {
          const n = g.nodes.get(id), p = s.pos[id];
          if (!n || !p) return null;
          const sel = id === s.selected, center = id === s.center;
          const hidden = hiddenNeighbours(g, s, id, kinds).length;
          const canCollapse = !!s.addedBy[id]?.length;
          const fill = n.kind === "fragment" ? TYPE_FILL[n.type ?? ""] ?? "#E4E6FF" : "#F4F5FA";
          const line = n.kind === "fragment" ? TYPE_LINE[n.type ?? ""] ?? "#4F46E5" : "#64708B";
          const r = sel ? 24 : 18;
          return (
            <g key={id} transform={`translate(${p.x} ${p.y})`} opacity={s.selected && !sel && !neighbours(g, s.selected).some((x) => x.id === id) && !center ? 0.55 : 1}>
              <g data-hit role="button" tabIndex={0} aria-label={`${n.label}${n.kind === "fragment" ? `, ${n.type?.replace(/_/g, " ")}` : `, ${n.kind}`}${hidden ? `, ${hidden} more connections` : ""}. Select`}
                onClick={() => onSelect(id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(id))} className="cursor-pointer outline-none [&:focus-visible>.ring]:opacity-100">
                <circle className="ring opacity-0" r={r + 6} fill="none" stroke="#171A35" strokeWidth={2} />
                {n.kind === "fragment" ? <circle r={r} fill={fill} stroke={line} strokeWidth={sel ? 3.5 : 2} /> : <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={n.kind === "document" ? 3 : 8} fill={fill} stroke={line} strokeWidth={sel ? 3 : 1.6} />}
                {center && <text y={4} textAnchor="middle" fontSize="12" fill={line} aria-hidden>★</text>}
                <text y={r + 16} textAnchor="middle" fontSize={sel ? 14 : 12.5} fontWeight={sel ? 700 : 500} fill="#171A35" paintOrder="stroke" stroke="#fff" strokeWidth="4">{short(n.label, sel ? 34 : 24)}</text>
                <title>{n.label}</title>
              </g>
              {hidden > 0 && (
                <g data-hit role="button" tabIndex={0} aria-label={`Expand ${hidden} connections of ${n.label}`} transform={`translate(${r * 0.75} ${-r * 0.95})`} onClick={() => onExpand(id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onExpand(id))} className="cursor-pointer">
                  <rect x={-2} y={-10} width={hidden > 9 ? 34 : 28} height={18} rx={9} fill="#4F46E5" />
                  <text x={hidden > 9 ? 15 : 12} y={3} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff">+{hidden}</text>
                </g>
              )}
              {canCollapse && (
                <g data-hit role="button" tabIndex={0} aria-label={`Collapse what was expanded from ${n.label}`} transform={`translate(${-r * 0.75 - 22} ${-r * 0.95})`} onClick={() => onCollapse(id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onCollapse(id))} className="cursor-pointer">
                  <rect x={-2} y={-10} width={22} height={18} rx={9} fill="#fff" stroke="#64708B" />
                  <text x={9} y={3} textAnchor="middle" fontSize="12" fontWeight="700" fill="#171A35">−</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-x-3 gap-y-1 border-t border-paper-line px-4 py-2 text-xs text-ink-soft">
        <span><span className="font-semibold text-ink">+N</span> expands connections · <span className="font-semibold text-ink">−</span> collapses · click a line to inspect it · drag to pan</span>
        <span className="ml-auto">{s.visible.length} shown of {g.nodes.size}</span>
      </figcaption>
    </figure>
  );
}

function Quote({ f }: { f?: Fragment }) {
  if (!f) return null;
  return <blockquote className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border-l-4 border-tint-indigo-line bg-paper p-2 text-xs text-ink">{f.original_text}</blockquote>;
}
const docTitle = (docs: { id: string; title: string }[], id: string) => docs.find((d) => d.id === id)?.title ?? id;

function NodePanel({ g, s, kinds, id, fragments, documents, filing, onOpen, onExpand, onCollapse, onLevel, onFollow, onEdge }: {
  g: XGraph; s: XState; kinds: Set<string>; id: string; fragments: Fragment[]; documents: { id: string; title: string }[]; filing?: Record<string, { id: string; name: string } | null>; onOpen?: (id: string) => void;
  onExpand: (id: string, only?: string[]) => void; onCollapse: (id: string) => void; onLevel: (id: string) => void; onFollow: (id: string) => void; onEdge: (e: XEdge) => void;
}) {
  const n = g.nodes.get(id);
  const f = fragments.find((x) => x.id === id);
  const all = neighbours(g, id, kinds);
  const hidden = all.filter((x) => !s.visible.includes(x.id));
  const [more, setMore] = useState<Record<string, boolean>>({});
  if (!n) return null;
  const groups = [...new Set(all.map((x) => x.kind))];
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="brand">{n.kind === "fragment" ? n.type?.replace(/_/g, " ") : n.kind === "item" ? "context database item" : "document"}</Badge>
          {f && f.status !== "active" && <Badge tone="warn">{f.status === "pending" ? "pending review" : f.status}</Badge>}
          {f && <Badge>trust {f.trust_grade}</Badge>}
        </div>
        <h3 className="mt-1 font-serif text-lg font-semibold leading-snug text-ink">{n.label}</h3>
        {f && <p className="mt-1 text-sm text-ink">{f.lean_text}</p>}
        {f && <p className="mt-2 text-xs text-ink-soft">From <strong className="text-ink">{docTitle(documents, f.source_id)}</strong>{f.owner ? ` · owner ${f.owner}` : ""}{filing?.[id] ? <> · filed under <a className="text-brand-deep underline" href={`/steps/model?item=${encodeURIComponent(filing[id]!.id)}`}>{filing[id]!.name}</a></> : null}</p>}
        {f && (f.source_span ? <Quote f={f} /> : <p className="mt-1 text-xs text-ink-soft">No exact source passage recorded.</p>)}
        {f && onOpen && <button onClick={() => onOpen(id)} className="mt-2 text-sm font-medium text-brand-deep hover:underline">Full details and version history →</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        {hidden.length > 0 && <Button variant="primary" onClick={() => onExpand(id)}>Expand connections ({Math.min(hidden.length, CAP)}{hidden.length > CAP ? ` of ${hidden.length}` : ""})</Button>}
        {!!s.addedBy[id]?.length && <Button variant="secondary" onClick={() => onCollapse(id)}>Collapse</Button>}
        {all.some((x) => s.visible.includes(x.id) && hiddenNeighbours(g, s, x.id, kinds).length) && <Button variant="ghost" onClick={() => onLevel(id)}>Expand one more level</Button>}
      </div>
      <div>
        <h4 className="text-sm font-semibold text-ink">Connections ({all.length}){hidden.length ? <span className="font-normal text-ink-soft"> · {hidden.length} not shown yet</span> : null}</h4>
        {!all.length && <p className="mt-1 text-sm text-ink-soft">No connections{kinds.size < PRIORITY.length ? " with the current filters" : ""}.</p>}
        <div className="mt-2 space-y-3">
          {groups.map((k) => {
            const xs = all.filter((x) => x.kind === k);
            const shown = more[k] ? xs : xs.slice(0, 6);
            return (
              <div key={k}>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  <svg width="18" height="6" aria-hidden><line x1="1" y1="3" x2="17" y2="3" stroke={KIND_STYLE[k]?.stroke ?? "#9AA3BC"} strokeWidth="2.5" strokeDasharray={KIND_STYLE[k]?.dash} /></svg>
                  {relationLabel(k)} ({xs.length})
                </div>
                <ul className="mt-1 space-y-1">
                  {shown.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 text-sm">
                      <button onClick={() => onEdge(x.edge)} className="min-w-0 flex-1 truncate text-left text-ink hover:underline" title={`${relationLabel(x.kind)}: ${g.nodes.get(x.id)?.label}`}>{x.out ? "→ " : "← "}{g.nodes.get(x.id)?.label}</button>
                      {s.visible.includes(x.id) ? <span className="shrink-0 text-xs text-ink-soft">shown</span> : <button onClick={() => onExpand(id, [x.id])} className="shrink-0 rounded-md bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-deep hover:bg-brand hover:text-white">+ Show</button>}
                      <button onClick={() => onFollow(x.id)} className="shrink-0 text-xs font-medium text-brand-deep hover:underline" aria-label={`Explore ${g.nodes.get(x.id)?.label}`}>Explore</button>
                    </li>
                  ))}
                </ul>
                {xs.length > 6 && <button onClick={() => setMore((m) => ({ ...m, [k]: !m[k] }))} className="mt-1 text-xs font-medium text-brand-deep hover:underline">{more[k] ? "Show fewer" : `Show ${xs.length - 6} more connections`}</button>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EdgePanel({ g, e, fragments, documents, onFollow, onClose }: { g: XGraph; e: XEdge; fragments: Fragment[]; documents: { id: string; title: string }[]; onFollow: (id: string) => void; onClose: () => void }) {
  const a = fragments.find((f) => f.id === e.src), b = fragments.find((f) => f.id === e.dst);
  const statuses = [a?.status, b?.status].filter((x) => x && x !== "active");
  const status = e.kind === "conflicts_with" ? "Conflict: needs a decision (Health check, Step 6)" : statuses.length ? "Proposed: one side is pending review" : e.derived ? "Derived from where the piece was found or filed" : "From extraction";
  const Side = ({ label, id, f }: { label: string; id: string; f?: Fragment }) => (
    <div className="rounded-xl border border-paper-line p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{label}</div>
      <button onClick={() => onFollow(id)} className="mt-0.5 text-left font-semibold text-ink hover:underline">{g.nodes.get(id)?.label}</button>
      {f ? <><p className="text-xs text-ink-soft">{f.type.replace(/_/g, " ")} · {docTitle(documents, f.source_id)}</p>{f.source_span ? <Quote f={f} /> : <p className="mt-1 text-xs text-ink-soft">No exact source passage recorded.</p>}</> : null}
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Relationship</div>
          <h3 className="font-serif text-lg font-semibold text-ink">{relationLabel(e.kind)}</h3>
        </div>
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
      <p className="text-sm text-ink">{RELATION[e.kind]?.explain ?? "A stored relationship between the two."}</p>
      <p className={cx("rounded-lg px-3 py-1.5 text-sm", e.kind === "conflicts_with" ? "bg-bad-soft text-bad" : "bg-paper text-ink")}>{status}</p>
      <Side label="From" id={e.src} f={a} />
      <Side label="To" id={e.dst} f={b} />
      <Button variant="secondary" onClick={() => onFollow(e.dst)}>Explore this connection →</Button>
    </div>
  );
}

function ListView({ g, kinds, onEdge, onExplore, selected, fragments, documents }: { g: XGraph; kinds: Set<string>; onEdge: (e: XEdge | null) => void; onExplore: (e: XEdge) => void; selected: XEdge | null; fragments: Fragment[]; documents: { id: string; title: string }[] }) {
  const [q, setQ] = useState("");
  const rows = g.edges.filter((e) => kinds.has(e.kind)).filter((e) => !q.trim() || `${g.nodes.get(e.src)?.label} ${relationLabel(e.kind)} ${g.nodes.get(e.dst)?.label}`.toLowerCase().includes(q.toLowerCase()));
  const cell = (c: ReactNode) => <td className="px-2 py-1.5 align-top">{c}</td>;
  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 p-4">
        <label htmlFor="kg-list-q" className="sr-only">Search relationships</label>
        <input id="kg-list-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search relationships…" className="mb-3 min-h-[38px] w-full rounded-lg border border-paper-edge px-3 text-sm" />
        <p className="mb-2 text-xs text-ink-soft">{rows.length} of {g.edges.length} relationships</p>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full min-w-[520px] text-sm" aria-label="Relationships">
            <thead className="sticky top-0 bg-white"><tr className="border-b border-paper-line text-left text-xs uppercase tracking-wide text-ink-soft"><th className="px-2 py-1.5">From</th><th className="px-2 py-1.5">Relationship</th><th className="px-2 py-1.5">To</th><th className="px-2 py-1.5">Status</th><th /></tr></thead>
            <tbody>
              {rows.map((e, i) => {
                const pending = [e.src, e.dst].some((id) => fragments.find((f) => f.id === id)?.status === "pending");
                const on = selected && selected.src === e.src && selected.dst === e.dst && selected.kind === e.kind;
                return (
                  <tr key={i} className={cx("border-b border-paper-line", on && "bg-brand-soft")}>
                    {cell(<button onClick={() => onEdge(e)} className="text-left text-ink hover:underline">{g.nodes.get(e.src)?.label}</button>)}
                    {cell(<span className="whitespace-nowrap font-medium text-ink">{relationLabel(e.kind)}</span>)}
                    {cell(<button onClick={() => onEdge(e)} className="text-left text-ink hover:underline">{g.nodes.get(e.dst)?.label}</button>)}
                    {cell(e.kind === "conflicts_with" ? <Badge tone="bad">conflict</Badge> : pending ? <Badge tone="warn">pending</Badge> : <span className="text-xs text-ink-soft">{e.derived ? "derived" : "extracted"}</span>)}
                    {cell(<button onClick={() => onExplore(e)} className="whitespace-nowrap text-xs font-medium text-brand-deep hover:underline">Explore in graph</button>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <p className="p-3 text-sm text-ink-soft">No relationships match.</p>}
        </div>
      </div>
      <aside className="border-t border-paper-line p-4 lg:border-l lg:border-t-0">
        {selected ? <EdgePanel g={g} e={selected} fragments={fragments} documents={documents} onFollow={() => onExplore(selected)} onClose={() => onEdge(null)} /> : <p className="text-sm text-ink-soft">Select a row to see the relationship and its evidence.</p>}
      </aside>
    </div>
  );
}
