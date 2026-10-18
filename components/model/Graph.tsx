"use client";
/**
 * A small, dependency-free graph. Positions come from a force layout computed once per
 * graph (no continuous animation): connected items pull together, everything else pushes
 * apart. Pan with drag, zoom with the buttons or the wheel; every node is a keyboard stop,
 * and a list view gives the same relationships as text.
 */
import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { cx } from "@/components/ui";
import { familyOf } from "@/lib/model/types";
import { FAMILY_HEX } from "./shared";

export interface GNode { id: string; label: string; family: string; weight?: number; sub?: string; /** A second-hop node: drawn small, labelled on hover. */ minor?: boolean; /** Fixed radius (clusters). */ size?: number }
export interface GEdge { src: string; dst: string; kind: string; weight?: number; /** No direction: drawn without an arrow (e.g. links counted both ways between clusters). */ undirected?: boolean }

const W = 800, H = 520;

const radiusOf = (x: GNode, center?: string) => x.size ?? (x.id === center ? 22 : x.minor ? 6 : Math.min(18, 10 + (x.weight ?? 0) * 0.5));

/** Scale and centre positions so every circle and its label fits the canvas. */
function fit(p: { x: number; y: number }[], r: number[]) {
  const pad = 14, label = 26;
  const [x0, x1] = [Math.min(...p.map((q, i) => q.x - r[i] - 60)), Math.max(...p.map((q, i) => q.x + r[i] + 60))];
  const [y0, y1] = [Math.min(...p.map((q, i) => q.y - r[i])), Math.max(...p.map((q, i) => q.y + r[i] + label))];
  const s = Math.min((W - 2 * pad) / Math.max(x1 - x0, 1), (H - 2 * pad) / Math.max(y1 - y0, 1), 1.8);
  return p.map((q) => ({ x: (q.x - (x0 + x1) / 2) * s + W / 2, y: (q.y - (y0 + y1) / 2) * s + H / 2 }));
}

/** Evenly around a circle, big enough that no two circles (or their labels) touch. */
function ring(nodes: GNode[], center?: string) {
  const r = nodes.map((x) => radiusOf(x, center));
  const outer = nodes.map((x, i) => i).filter((i) => nodes[i].id !== center);
  const need = outer.reduce((a, i) => a + 2 * r[i] + 70, 0);
  const R = Math.max(160, need / (2 * Math.PI));
  const p = nodes.map(() => ({ x: 0, y: 0 }));
  outer.forEach((i, k) => { const a = (k / outer.length) * Math.PI * 2 - Math.PI / 2; p[i] = { x: Math.cos(a) * R * 1.25, y: Math.sin(a) * R }; });
  return fit(p, r);
}

function layout(nodes: GNode[], edges: GEdge[], center?: string) {
  const n = nodes.length;
  const r = nodes.map((x) => radiusOf(x, center));
  const idx = new Map(nodes.map((x, i) => [x.id, i]));
  // Deterministic start: a spiral, centre item in the middle.
  const p = nodes.map((x, i) => (x.id === center ? { x: W / 2, y: H / 2 } : { x: W / 2 + Math.cos(i * 2.4) * (40 + 9 * i), y: H / 2 + Math.sin(i * 2.4) * (30 + 7 * i) }));
  const es = edges.map((e) => [idx.get(e.src), idx.get(e.dst)] as const).filter((e): e is readonly [number, number] => e[0] !== undefined && e[1] !== undefined);
  const k = Math.min(150, Math.sqrt((W * H) / Math.max(n, 1)) * 0.75);
  for (let it = 0; it < 260; it++) {
    const t = 1 - it / 260;
    const d = p.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = p[i].x - p[j].x || 0.01, dy = p[i].y - p[j].y || 0.01;
      const dist2 = dx * dx + dy * dy, f = (k * k) / dist2;
      d[i].x += dx * f * 0.12; d[i].y += dy * f * 0.12; d[j].x -= dx * f * 0.12; d[j].y -= dy * f * 0.12;
    }
    for (const [a, b] of es) {
      const dx = p[a].x - p[b].x, dy = p[a].y - p[b].y, dist = Math.sqrt(dx * dx + dy * dy) || 1, f = (dist - k) / dist * 0.08;
      d[a].x -= dx * f; d[a].y -= dy * f; d[b].x += dx * f; d[b].y += dy * f;
    }
    for (let i = 0; i < n; i++) {
      if (nodes[i].id === center) continue;
      d[i].x += (W / 2 - p[i].x) * 0.012; d[i].y += (H / 2 - p[i].y) * 0.016;
      const m = Math.hypot(d[i].x, d[i].y), cap = 18 * t + 1;
      p[i].x += m > cap ? (d[i].x / m) * cap : d[i].x;
      p[i].y += m > cap ? (d[i].y / m) * cap : d[i].y;
    }
  }
  // No overlaps: push apart any two circles closer than their radii plus room for a label.
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = p[j].x - p[i].x || 0.01, dy = p[j].y - p[i].y || 0.01, dist = Math.hypot(dx, dy), min = r[i] + r[j] + 22;
      if (dist >= min) continue;
      const push = (min - dist) / 2, ux = dx / dist, uy = dy / dist;
      if (nodes[i].id !== center) { p[i].x -= ux * push; p[i].y -= uy * push; }
      if (nodes[j].id !== center) { p[j].x += ux * push; p[j].y += uy * push; }
      moved = true;
    }
    if (!moved) break;
  }
  return fit(p, r);
}

export function Graph({ nodes, edges, center, onOpen, label, height = "h-[380px] sm:h-[460px]", arrange = "force" }: { nodes: GNode[]; edges: GEdge[]; center?: string; onOpen: (id: string) => void; label: string; height?: string; arrange?: "force" | "ring" }) {
  const pos = useMemo(() => (arrange === "ring" ? ring(nodes, center) : layout(nodes, edges, center)), [nodes, edges, center, arrange]);
  const at = useMemo(() => new Map(nodes.map((x, i) => [x.id, pos[i]])), [nodes, pos]);
  const [hot, setHot] = useState<string | null>(null);
  const [asList, setAsList] = useState(false);
  const [vb, setVb] = useState({ x: 0, y: 0, w: W, h: H });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const zoom = (f: number) => setVb((v) => { const w = Math.min(W * 2, Math.max(W / 4, v.w * f)), h = (w / W) * H; return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h }; });
  const down = (e: RPointerEvent) => { if ((e.target as Element).closest("[data-node]")) return; drag.current = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y }; (e.currentTarget as Element).setPointerCapture(e.pointerId); };
  const move = (e: RPointerEvent) => {
    if (!drag.current || !svg.current) return;
    const r = svg.current.getBoundingClientRect(), s = vb.w / r.width;
    setVb((v) => ({ ...v, x: drag.current!.vx - (e.clientX - drag.current!.x) * s, y: drag.current!.vy - (e.clientY - drag.current!.y) * s }));
  };
  const near = (id: string) => !hot || id === hot || edges.some((e) => (e.src === hot && e.dst === id) || (e.dst === hot && e.src === id));
  const fams = [...new Set(nodes.map((x) => x.family))];
  const name = (id: string) => nodes.find((x) => x.id === id)?.label ?? id;

  if (!nodes.length) return <p className="rounded-xl border border-dashed border-paper-edge bg-paper px-4 py-6 text-center text-sm text-ink-soft">No relationships yet. Add one to start the map.</p>;
  return (
    <figure className="relative overflow-hidden rounded-2xl border border-paper-line bg-gradient-to-b from-white to-paper">
      <div className="absolute right-2 top-2 z-10 flex gap-1">
        {!asList && <>
          <button onClick={() => zoom(0.8)} aria-label="Zoom in" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line bg-white text-lg text-ink shadow-sm hover:bg-brand-soft">+</button>
          <button onClick={() => zoom(1.25)} aria-label="Zoom out" className="grid h-9 w-9 place-items-center rounded-lg border border-paper-line bg-white text-lg text-ink shadow-sm hover:bg-brand-soft">−</button>
          <button onClick={() => setVb({ x: 0, y: 0, w: W, h: H })} className="h-9 rounded-lg border border-paper-line bg-white px-2 text-xs font-medium text-ink shadow-sm hover:bg-brand-soft">Reset</button>
        </>}
        <button onClick={() => setAsList((a) => !a)} aria-pressed={asList} className="h-9 rounded-lg border border-paper-line bg-white px-2 text-xs font-medium text-ink shadow-sm hover:bg-brand-soft">{asList ? "Map" : "List"}</button>
      </div>
      {asList ? (
        <ul className={cx("overflow-y-auto p-4 pt-14 text-sm", height)} aria-label={label}>
          {edges.map((e, i) => (
            <li key={i} className="flex flex-wrap items-center gap-1.5 border-b border-paper-line py-1.5 last:border-0">
              <button onClick={() => onOpen(e.src)} className="font-medium text-ink hover:underline">{name(e.src)}</button>
              <span className="rounded-md bg-paper-peri px-1.5 text-xs text-ink">{e.kind.replace(/_/g, " ")}</span>
              <button onClick={() => onOpen(e.dst)} className="font-medium text-ink hover:underline">{name(e.dst)}</button>
            </li>
          ))}
        </ul>
      ) : (
        <svg ref={svg} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} role="group" aria-label={label} className={cx("w-full touch-none select-none", height, "cursor-grab active:cursor-grabbing")}
          onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} onWheel={(e) => zoom(e.deltaY > 0 ? 1.1 : 0.9)}>
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#9AA3BC" /></marker>
          </defs>
          {edges.map((e, i) => {
            const a = at.get(e.src), b = at.get(e.dst);
            if (!a || !b) return null;
            const lit = hot && (e.src === hot || e.dst === hot);
            const sn = nodes.find((x) => x.id === e.src)!, dn = nodes.find((x) => x.id === e.dst)!;
            const ang = Math.atan2(b.y - a.y, b.x - a.x), rs = radiusOf(sn, center) + 2, rd = radiusOf(dn, center) + (e.undirected ? 2 : 5);
            const x1 = a.x + Math.cos(ang) * rs, y1 = a.y + Math.sin(ang) * rs, x2 = b.x - Math.cos(ang) * rd, y2 = b.y - Math.sin(ang) * rd;
            // Undirected cluster links bend gently toward the middle, so crossing lines stay readable.
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, cxp = e.undirected ? mx + (W / 2 - mx) * 0.25 : mx, cyp = e.undirected ? my + (H / 2 - my) * 0.25 : my;
            const lx = (x1 + 2 * cxp + x2) / 4, ly = (y1 + 2 * cyp + y2) / 4;
            return (
              <g key={i} className="motion-safe:transition-opacity motion-safe:duration-150" opacity={hot && !lit ? 0.12 : 1}>
                <path d={`M${x1} ${y1} Q${cxp} ${cyp} ${x2} ${y2}`} fill="none" stroke={lit ? "#4F46E5" : "#B8BFD3"} strokeLinecap="round" strokeWidth={lit ? 2.5 : 1.2 + (e.weight ? Math.min(e.weight, 8) * 0.6 : 0)} markerEnd={e.undirected ? undefined : "url(#arrow)"} />
                {lit && (
                  <g transform={`translate(${lx} ${ly})`}>
                    <rect x={-e.kind.length * 3.4 - 8} y={-11} width={e.kind.length * 6.8 + 16} height={22} rx={11} fill="#fff" stroke="#C3C8FF" />
                    <text y={4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#3730A3">{e.kind.replace(/_/g, " ")}</text>
                  </g>
                )}
              </g>
            );
          })}
          {nodes.map((x, i) => {
            const q = pos[i], c = FAMILY_HEX(x.family), big = x.id === center, r = radiusOf(x, center);
            const showLabel = !x.minor || hot === x.id || (hot !== null && near(x.id) && hot !== center);
            return (
              <g key={x.id} data-node role="link" tabIndex={0} aria-label={`${x.label}, ${familyOf(x.family).singular}${x.sub ? `, ${x.sub}` : ""}. Open`}
                transform={`translate(${q.x} ${q.y})`} opacity={near(x.id) ? 1 : 0.25}
                onMouseEnter={() => setHot(x.id)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(x.id)} onBlur={() => setHot(null)}
                onClick={() => onOpen(x.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(x.id))}
                className="cursor-pointer outline-none motion-safe:transition-opacity motion-safe:duration-150 [&:focus-visible>circle]:stroke-[#171A35] [&:focus-visible>circle]:stroke-[3]">
                <circle r={r + (hot === x.id ? 3 : 0)} fill={big ? c.solid : c.soft} stroke={c.solid} strokeWidth={big ? 0 : 2} className="motion-safe:transition-all motion-safe:duration-150" />
                {x.sub && <text y={x.size ? 6 : 4} textAnchor="middle" fontSize={x.size ? 16 : 10} fontWeight="700" fill={big ? "#fff" : c.ink}>{x.sub}</text>}
                {showLabel && <text y={r + 14} textAnchor="middle" fontSize={big ? 13 : 11} fontWeight={big ? 700 : 500} fill="#171A35" paintOrder="stroke" stroke="#fff" strokeWidth="3">{x.label.length > 22 ? `${x.label.slice(0, 21)}…` : x.label}</text>}
              </g>
            );
          })}
        </svg>
      )}
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-paper-line bg-white px-3 py-2 text-xs text-ink-soft">
        {fams.map((f) => <span key={f} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: FAMILY_HEX(f).solid }} />{familyOf(f).label}</span>)}
        <span className="ml-auto hidden sm:inline">Hover or focus a node to see its links · drag to pan</span>
      </figcaption>
    </figure>
  );
}

/** The neighbourhood of one item: its direct links, plus the strongest second-hop links, capped. */
export function neighbourhood(items: { id: string; name: string; label?: string; family: string }[], links: { src: string; dst: string; kind: string }[], center: string, cap = 22) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const touching = (id: string) => links.filter((l) => l.src === id || l.dst === id);
  const first = new Set(touching(center).map((l) => (l.src === center ? l.dst : l.src)));
  const ids = new Set([center, ...[...first].slice(0, cap - 1)]);
  for (const id of [...first]) {
    if (ids.size >= cap) break;
    for (const l of touching(id)) { if (ids.size >= cap) break; ids.add(l.src === id ? l.dst : l.src); }
  }
  const nodes: GNode[] = [...ids].filter((id) => byId.has(id)).map((id) => ({ id, label: byId.get(id)!.label ?? byId.get(id)!.name, family: byId.get(id)!.family, weight: touching(id).length, minor: id !== center && !first.has(id) }));
  const edges: GEdge[] = links.filter((l) => ids.has(l.src) && ids.has(l.dst)).map((l) => ({ src: l.src, dst: l.dst, kind: l.kind }));
  return { nodes, edges };
}
