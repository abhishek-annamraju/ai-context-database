"use client";
import type { MapNode } from "@/lib/engine/intent";
import { color as C } from "@/lib/theme";

const RING = { domain: 0, persona: 115, question: 215, term: 300 } as const;
const COLOR = { confirmed: C.ok.DEFAULT, suggested: C.glow.DEFAULT, pending: C.ink.faint, rejected: C.paper.line } as const;
const R = { domain: 30, persona: 18, question: 7, term: 11 } as const;

/** Domain at the centre, then personas, questions and terms on rings. Confirmed glow, rejected fade. */
export function IntentMap({ nodes, edges }: { nodes: MapNode[]; edges: [string, string][] }) {
  const size = 660, c = size / 2;
  const pos = new Map<string, [number, number]>();
  for (const kind of ["domain", "persona", "question", "term"] as const) {
    const ns = nodes.filter((n) => n.kind === kind);
    ns.forEach((n, i) => {
      const a = (2 * Math.PI * i) / Math.max(1, ns.length) - Math.PI / 2 + (kind === "question" ? 0.25 : kind === "term" ? 0.12 : 0);
      pos.set(n.id, [c + RING[kind] * Math.cos(a), c + RING[kind] * Math.sin(a)]);
    });
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-auto w-full" role="img" aria-label="Intent map">
      <defs>
        <radialGradient id="glow"><stop offset="0%" stopColor={C.glow.muted} stopOpacity="0.9" /><stop offset="100%" stopColor={C.glow.muted} stopOpacity="0" /></radialGradient>
      </defs>
      {[RING.persona, RING.question, RING.term].map((r) => <circle key={r} cx={c} cy={c} r={r} fill="none" stroke={C.paper.line} strokeDasharray="3 5" />)}
      {edges.map(([a, b], i) => {
        const pa = pos.get(a), pb = pos.get(b);
        if (!pa || !pb) return null;
        const faded = nodes.find((n) => n.id === b)?.status === "rejected";
        return <line key={i} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]} stroke={faded ? C.paper.peri : C.paper.edge} strokeWidth={1} />;
      })}
      {nodes.map((n) => {
        const [x, y] = pos.get(n.id)!;
        const r = R[n.kind];
        return (
          <g key={n.id} opacity={n.status === "rejected" ? 0.35 : 1}>
            <title>{`${n.label} (${n.status})`}</title>
            {n.status === "confirmed" && <circle cx={x} cy={y} r={r * 2.1} fill="url(#glow)" className="glow-pulse" />}
            <circle cx={x} cy={y} r={r} fill={n.kind === "domain" ? C.brand.DEFAULT : COLOR[n.status]} stroke={C.paper.card} strokeWidth={2} />
            {n.kind !== "question" && (
              <text x={x} y={y + (n.kind === "domain" ? 4 : r + 13)} textAnchor="middle" fontSize={n.kind === "domain" ? 10 : 11} fill={n.kind === "domain" ? C.paper.card : C.ink.soft} fontWeight={n.kind === "domain" ? 600 : 500}>
                {n.kind === "domain" ? n.label.split(" ")[0] : n.label.length > 22 ? n.label.slice(0, 21) + "…" : n.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
