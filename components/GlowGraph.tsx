"use client";
import { useMemo } from "react";
import { color as C } from "@/lib/theme";

export interface GNode { id: string; label: string; group: string; glow?: number; hop?: number; status?: string; front?: boolean }
export interface GEdge { src: string; dst: string; kind: string; strength: number }

const KIND_COLOR: Record<string, string> = {
  conflicts_with: C.bad.DEFAULT, supersedes: C.ink.soft, branch_of: C.glow.DEFAULT, co_used: C.cyan.deep, derived_from: C.ink.faint, defines: C.brand.DEFAULT, applies_to: C.ink.faint,
};

/** Deterministic force layout (fixed iterations) so the graph is stable between renders. */
function layout(nodes: GNode[], edges: GEdge[], w: number, h: number) {
  const groups = [...new Set(nodes.map((n) => n.group))];
  const p = new Map(nodes.map((n, i) => {
    const g = groups.indexOf(n.group);
    const a = (2 * Math.PI * g) / Math.max(1, groups.length);
    return [n.id, { x: w / 2 + Math.cos(a) * w * 0.3 + ((i * 37) % 60) - 30, y: h / 2 + Math.sin(a) * h * 0.3 + ((i * 53) % 60) - 30 }];
  }));
  const ids = nodes.map((n) => n.id);
  for (let it = 0; it < 220; it++) {
    const f = new Map(ids.map((id) => [id, { x: 0, y: 0 }]));
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = p.get(ids[i])!, b = p.get(ids[j])!;
        const dx = a.x - b.x, dy = a.y - b.y, d2 = Math.max(dx * dx + dy * dy, 25);
        const k = 2200 / d2;
        f.get(ids[i])!.x += dx * k / Math.sqrt(d2); f.get(ids[i])!.y += dy * k / Math.sqrt(d2);
        f.get(ids[j])!.x -= dx * k / Math.sqrt(d2); f.get(ids[j])!.y -= dy * k / Math.sqrt(d2);
      }
    for (const e of edges) {
      const a = p.get(e.src), b = p.get(e.dst);
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = (d - 70) * 0.02;
      f.get(e.src)!.x += dx / d * k * d * 0.05; f.get(e.src)!.y += dy / d * k * d * 0.05;
      f.get(e.dst)!.x -= dx / d * k * d * 0.05; f.get(e.dst)!.y -= dy / d * k * d * 0.05;
    }
    for (const id of ids) {
      const q = p.get(id)!, fo = f.get(id)!;
      q.x += Math.max(-8, Math.min(8, fo.x + (w / 2 - q.x) * 0.004));
      q.y += Math.max(-8, Math.min(8, fo.y + (h / 2 - q.y) * 0.004));
      q.x = Math.max(24, Math.min(w - 24, q.x));
      q.y = Math.max(20, Math.min(h - 20, q.y));
    }
  }
  return p;
}

export function GlowGraph({ nodes, edges, height = 460, onSelect, selected, labels = "lit" }: { nodes: GNode[]; edges: GEdge[]; height?: number; onSelect?: (id: string) => void; selected?: string | null; labels?: "all" | "lit" }) {
  const w = 760;
  const pos = useMemo(() => layout(nodes, edges, w, height), [nodes.map((n) => n.id).join("|"), edges.length, height]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-auto w-full" role="img" aria-label="Fragment graph">
      <defs>
        <radialGradient id="g-glow"><stop offset="0%" stopColor={C.glow.DEFAULT} stopOpacity="0.85" /><stop offset="100%" stopColor={C.glow.DEFAULT} stopOpacity="0" /></radialGradient>
      </defs>
      {edges.map((e, i) => {
        const a = pos.get(e.src), b = pos.get(e.dst);
        if (!a || !b) return null;
        const lit = (nodes.find((n) => n.id === e.src)?.glow ?? 0) > 0.3 && (nodes.find((n) => n.id === e.dst)?.glow ?? 0) > 0.3;
        return (
          <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={lit ? C.glow.DEFAULT : KIND_COLOR[e.kind] ?? C.paper.edge} strokeOpacity={lit ? 0.9 : 0.45}
            strokeWidth={0.6 + e.strength * 3.2} strokeDasharray={e.kind === "conflicts_with" ? "5 4" : undefined}>
            <title>{`${e.kind} (strength ${e.strength.toFixed(2)})`}</title>
          </line>
        );
      })}
      {nodes.map((n) => {
        const q = pos.get(n.id)!;
        const g = n.glow ?? 0;
        const showLabel = labels === "all" || g >= 0.3 || selected === n.id;
        return (
          <g key={n.id} onClick={() => onSelect?.(n.id)} className={onSelect ? "cursor-pointer" : undefined}>
            <title>{`${n.label}${n.glow !== undefined ? ` — glow ${g.toFixed(2)}${n.hop ? `, hop ${n.hop}` : ""}` : ""}`}</title>
            {g > 0.05 && <circle cx={q.x} cy={q.y} r={10 + g * 26} fill="url(#g-glow)" opacity={Math.min(1, g + 0.15)} />}
            <circle cx={q.x} cy={q.y} r={selected === n.id ? 9 : 7} fill={n.status && n.status !== "active" ? C.paper.line : g >= 0.3 ? C.glow.DEFAULT : C.brand.DEFAULT}
              stroke={n.front ? C.glow.DEFAULT : C.paper.card} strokeWidth={n.front ? 3 : 1.5} />
            {showLabel && <text x={q.x + 11} y={q.y + 4} fontSize={10.5} fill={C.ink.DEFAULT}>{n.label.length > 30 ? n.label.slice(0, 29) + "…" : n.label}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function EdgeLegend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-ink-soft">
      {Object.entries(KIND_COLOR).map(([k, c]) => (
        <span key={k} className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4" style={{ background: c }} />{k.replace("_", " ")}</span>
      ))}
    </div>
  );
}
