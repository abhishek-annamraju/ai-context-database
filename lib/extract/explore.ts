/**
 * The knowledge-graph explorer's logic, kept pure so it can be tested. Exploration starts
 * from one item, shows a capped first level, and grows only when someone asks: expand a
 * node, follow a connection, collapse a branch, go back. Existing nodes never move; new ones
 * are placed around the node they came from. The underlying links are never changed.
 */
import type { Fragment, Link } from "../engine/types";

export interface XNode { id: string; label: string; kind: "fragment" | "document" | "item"; type?: string; status?: string; detail?: string }
export interface XEdge { src: string; dst: string; kind: string; derived?: boolean }
export interface XGraph { nodes: Map<string, XNode>; edges: XEdge[]; adj: Map<string, XEdge[]> }
export interface Pos { x: number; y: number }
export interface XState {
  center: string | null;
  selected: string | null;
  visible: string[];
  /** Which nodes each expansion added, so a branch can be collapsed again. */
  addedBy: Record<string, string[]>;
  pos: Record<string, Pos>;
  /** Items followed along real links, from the starting item. */
  trail: string[];
}

/** Plain-language names and explanations for every relationship kind the data can hold. */
export const RELATION: Record<string, { label: string; explain: string }> = {
  conflicts_with: { label: "conflicts with", explain: "They say different things about the same concept; an answer must pick one meaning or ask." },
  supersedes: { label: "supersedes", explain: "The newer statement replaces the older one; the older one is kept as history." },
  branch_of: { label: "is a branch of", explain: "A team-specific version of the same concept (for example finance vs operations)." },
  co_used: { label: "is used with", explain: "Answers have used both together; retrieving one should bring the other." },
  derived_from: { label: "is derived from", explain: "It is calculated or worked out from the other." },
  defines: { label: "defines", explain: "It states what the other means." },
  applies_to: { label: "applies to", explain: "It governs how the other is read or calculated." },
  filed_under: { label: "is filed under", explain: "Where this piece lives in the context database (Step 2)." },
  from_document: { label: "comes from", explain: "The document this piece was extracted from." },
};
export const relationLabel = (kind: string) => RELATION[kind]?.label ?? kind.replace(/_/g, " ");
/** What to show first when a node has many connections: conflicts and dependencies before co-use. */
export const PRIORITY = ["conflicts_with", "derived_from", "defines", "applies_to", "supersedes", "branch_of", "co_used", "filed_under", "from_document"];
export const DEPENDENCIES = new Set(["derived_from", "applies_to", "defines"]);

export function buildGraph(fragments: Fragment[], links: Link[], opts: { documents?: { id: string; title: string }[]; filing?: Record<string, { id: string; name: string } | null> } = {}): XGraph {
  const nodes = new Map<string, XNode>();
  const kept = fragments.filter((f) => f.status !== "rejected");
  for (const f of kept) nodes.set(f.id, { id: f.id, label: f.title, kind: "fragment", type: f.type, status: f.status, detail: f.lean_text });
  const edges: XEdge[] = links.filter((l) => nodes.has(l.src) && nodes.has(l.dst) && l.src !== l.dst).map((l) => ({ src: l.src, dst: l.dst, kind: l.kind }));
  if (opts.documents) {
    for (const f of kept) {
      const d = opts.documents.find((x) => x.id === f.source_id);
      if (!d) continue;
      nodes.set(`doc:${d.id}`, { id: `doc:${d.id}`, label: d.title, kind: "document" });
      edges.push({ src: f.id, dst: `doc:${d.id}`, kind: "from_document", derived: true });
    }
  }
  if (opts.filing) {
    for (const f of kept) {
      const it = opts.filing[f.id];
      if (!it) continue;
      nodes.set(`item:${it.id}`, { id: `item:${it.id}`, label: it.name, kind: "item" });
      edges.push({ src: f.id, dst: `item:${it.id}`, kind: "filed_under", derived: true });
    }
  }
  const adj = new Map<string, XEdge[]>();
  for (const e of edges) for (const id of [e.src, e.dst]) (adj.get(id) ?? adj.set(id, []).get(id)!).push(e);
  return { nodes, edges, adj };
}

export interface Neighbour { id: string; edge: XEdge; kind: string; out: boolean }
/** Every neighbour of a node (one entry per neighbour, its most important link), most important first. */
export function neighbours(g: XGraph, id: string, kinds?: Set<string>): Neighbour[] {
  const best = new Map<string, Neighbour>();
  for (const e of g.adj.get(id) ?? []) {
    if (kinds && !kinds.has(e.kind)) continue;
    const other = e.src === id ? e.dst : e.src;
    const n = { id: other, edge: e, kind: e.kind, out: e.src === id };
    const cur = best.get(other);
    if (!cur || PRIORITY.indexOf(e.kind) < PRIORITY.indexOf(cur.kind)) best.set(other, n);
  }
  return [...best.values()].sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind) || (g.nodes.get(a.id)?.label ?? "").localeCompare(g.nodes.get(b.id)?.label ?? ""));
}
export const hiddenNeighbours = (g: XGraph, s: XState, id: string, kinds?: Set<string>) => neighbours(g, id, kinds).filter((n) => !s.visible.includes(n.id));

const R = 170, GAP = 92;
/** Positions for new nodes around their parent, away from where the parent came from, clear of existing nodes. */
export function placeNew(pos: Record<string, Pos>, parent: string, ids: string[], from?: Pos): Record<string, Pos> {
  const out = { ...pos };
  const p = pos[parent] ?? { x: 0, y: 0 };
  const base = from ? Math.atan2(p.y - from.y, p.x - from.x) : -Math.PI / 2;
  const spread = from ? Math.PI * 1.15 : Math.PI * 2;
  ids.forEach((id, i) => {
    if (out[id]) return;
    for (let ring = 0; ring < 6; ring++) {
      const r = R + ring * 75, steps = Math.max(ids.length, 8) + ring * 4;
      let placed = false;
      for (let k = 0; k < steps; k++) {
        // Spread evenly, starting from this node's own slot so siblings fan out.
        const slot = ((i + k) % steps) / (from ? Math.max(steps - 1, 1) : steps);
        const a = from ? base - spread / 2 + slot * spread : base + slot * spread;
        const c = { x: Math.round(p.x + Math.cos(a) * r), y: Math.round(p.y + Math.sin(a) * r) };
        if (Object.values(out).every((q) => Math.hypot(q.x - c.x, q.y - c.y) >= GAP)) { out[id] = c; placed = true; break; }
      }
      if (placed) return;
    }
    out[id] = { x: Math.round(p.x + Math.cos(i) * (R + 500)), y: Math.round(p.y + Math.sin(i) * (R + 500)) };
  });
  return out;
}

export const EMPTY: XState = { center: null, selected: null, visible: [], addedBy: {}, pos: {}, trail: [] };

/** Begin exploring from one item: it, centred, with its most important direct connections. */
export function startAt(g: XGraph, id: string, cap = 8, kinds?: Set<string>): XState {
  const s: XState = { center: id, selected: id, visible: [id], addedBy: {}, pos: { [id]: { x: 0, y: 0 } }, trail: [id] };
  return expand(g, s, id, { cap, kinds });
}

/** Reveal a node's next connections (or the given ones), capped. Nothing is drawn twice. */
export function expand(g: XGraph, s: XState, id: string, opts: { cap?: number; kinds?: Set<string>; only?: string[] } = {}): XState {
  const hidden = hiddenNeighbours(g, s, id, opts.kinds).map((n) => n.id).filter((x) => !opts.only || opts.only.includes(x));
  const add = hidden.slice(0, opts.cap ?? 8);
  if (!add.length) return s;
  const parentOf = Object.entries(s.addedBy).find(([, xs]) => xs.includes(id))?.[0];
  return {
    ...s,
    visible: [...s.visible, ...add],
    addedBy: { ...s.addedBy, [id]: [...(s.addedBy[id] ?? []), ...add] },
    pos: placeNew(s.pos, id, add, parentOf ? s.pos[parentOf] : undefined),
  };
}

/** Hide what a node's expansions revealed (and their own expansions), keeping anything still anchored elsewhere. */
export function collapse(s: XState, id: string): XState {
  const drop = new Set<string>();
  const walk = (x: string) => { for (const c of s.addedBy[x] ?? []) if (!drop.has(c)) { drop.add(c); walk(c); } };
  walk(id);
  const keep = new Set([s.center, s.selected, ...s.trail].filter(Boolean) as string[]);
  // A node revealed by another branch that stays open is still anchored.
  const anchored = new Set(Object.entries(s.addedBy).filter(([k]) => k !== id && !drop.has(k)).flatMap(([, xs]) => xs));
  for (const x of [...drop]) if (keep.has(x) || anchored.has(x)) drop.delete(x);
  const addedBy: Record<string, string[]> = {};
  for (const [k, xs] of Object.entries(s.addedBy)) if (k !== id && !drop.has(k)) addedBy[k] = xs.filter((x) => !drop.has(x));
  const pos = Object.fromEntries(Object.entries(s.pos).filter(([k]) => !drop.has(k)));
  return { ...s, visible: s.visible.filter((x) => !drop.has(x)), addedBy, pos };
}

/** Expand every visible neighbour of a node by one more level. */
export function expandLevel(g: XGraph, s: XState, id: string, cap = 4, kinds?: Set<string>): XState {
  return neighbours(g, id, kinds).filter((n) => s.visible.includes(n.id)).reduce((acc, n) => expand(g, acc, n.id, { cap, kinds }), s);
}

export const linked = (g: XGraph, a: string, b: string) => (g.adj.get(a) ?? []).some((e) => (e.src === a && e.dst === b) || (e.dst === a && e.src === b));

/** Select a node. Following a real link extends the trail; going back along it shortens it; anything else starts a new trail. */
export function select(g: XGraph, s: XState, id: string): XState {
  let trail = s.trail;
  const at = trail.indexOf(id);
  if (at >= 0) trail = trail.slice(0, at + 1);
  else if (trail.length && linked(g, trail[trail.length - 1], id)) trail = [...trail, id];
  else trail = [id];
  const visible = s.visible.includes(id) ? s.visible : [...s.visible, id];
  const pos = s.pos[id] ? s.pos : placeNew(s.pos, s.selected ?? s.center ?? id, [id]);
  return { ...s, selected: id, trail, visible, pos };
}

/** Starting points that come from the data: unresolved conflicts, the most connected items, key definitions. */
export function suggestions(g: XGraph, n = 4) {
  const frag = [...g.nodes.values()].filter((x) => x.kind === "fragment");
  const degree = (id: string) => neighbours(g, id).filter((x) => g.nodes.get(x.id)?.kind === "fragment").length;
  const conflicts = [...new Set(g.edges.filter((e) => e.kind === "conflicts_with").flatMap((e) => [e.src, e.dst]))].slice(0, n);
  const connected = frag.filter((x) => degree(x.id) > 0).sort((a, b) => degree(b.id) - degree(a.id) || a.label.localeCompare(b.label)).slice(0, n).map((x) => x.id);
  const definitions = frag.filter((x) => x.type === "definition" && degree(x.id) > 0 && !connected.includes(x.id)).sort((a, b) => degree(b.id) - degree(a.id)).slice(0, n).map((x) => x.id);
  return { conflicts, connected, definitions };
}

/** Items with no relationship to any other fragment. */
export const isolated = (g: XGraph) => [...g.nodes.values()].filter((x) => x.kind === "fragment" && !(g.adj.get(x.id) ?? []).some((e) => !e.derived)).map((x) => x.id);
