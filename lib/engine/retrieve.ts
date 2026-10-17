/**
 * Step 6 - spreading retrieval.
 *
 * Seeds come from term matching (fragment triggers), the vector store and the text
 * store, boosted when the fragment sits in a section the router picked. Glow then
 * spreads two hops along links, weighted by link strength and fragment freshness and
 * fading with distance. Front-of-mind fragments are always included.
 */
import { cosine, embed, terms } from "./embed";
import type { Route } from "./router";
import type { Memory } from "./store";
import { textOf, tokens, type Fragment } from "./types";

export interface Lit {
  id: string;
  glow: number;
  hop: number;
  via: string | null;
  reasons: string[];
  front: boolean;
}

export interface Retrieval {
  lit: Lit[];
  all: Lit[];
  totalGlow: number;
  tokensSent: number;
  tokensEverything: number;
}

const TRUST_W: Record<string, number> = { A: 1, B: 0.95, C: 0.88, D: 0.6, E: 0.5, F: 0.4 };
export const LIT_THRESHOLD = 0.3;
const DECAY = 0.55;

function phraseIn(text: string, p: string) {
  return new RegExp(`(?<![a-z0-9])${p.toLowerCase().replace(/[.*+?^${}()|[\]\\$]/g, "\\$&")}(?![a-z0-9])`).test(text);
}

export function retrieve(
  question: string,
  mem: Memory,
  routeInfo: Route,
  opts: { textHits?: { id: string; rank: number }[]; maxLit?: number; everythingTokens?: number } = {},
): Retrieval {
  const t = question.toLowerCase();
  const active = mem.fragments.filter((f) => f.status === "active");
  const byId = new Map(active.map((f) => [f.id, f]));
  const qv = embed(question);
  const qTerms = new Set(terms(question));
  const textRank = new Map((opts.textHits ?? inMemoryText(question, active)).map((h) => [h.id, h.rank]));
  const maxRank = Math.max(1e-9, ...textRank.values());
  const glow = new Map<string, Lit>();

  for (const f of active) {
    const reasons: string[] = [];
    const triggers = ((f.payload.triggers as string[]) ?? []).filter((p) => phraseIn(t, p));
    const trig = triggers.length ? Math.min(1, 0.7 + 0.1 * Math.max(...triggers.map((p) => p.split(" ").length)) + 0.05 * (triggers.length - 1)) : 0;
    if (trig) reasons.push(`term: ${triggers.slice(0, 3).join(", ")}`);
    const v = mem.vectors.get(f.id);
    const vec = v ? Math.max(0, cosine(qv, v)) : 0;
    if (vec > 0.2) reasons.push(`vector ${vec.toFixed(2)}`);
    const tx = (textRank.get(f.id) ?? 0) / maxRank;
    if (tx > 0) reasons.push(`text ${tx.toFixed(2)}`);
    const sec = routeInfo.sections.includes(f.section) ? 1 : 0;
    if (sec) reasons.push(`section ${f.section}`);
    const ent = routeInfo.entities.some((e) => textOf(f).toUpperCase().includes(e)) ? 1 : 0;
    if (ent) reasons.push("entity");
    let g = 0.6 * trig + 0.3 * vec + 0.15 * tx + 0.12 * sec + 0.1 * ent;
    if (sec && routeInfo.temporal && f.key === "rule.report_day") g = Math.max(g, 0.45);
    g *= (TRUST_W[f.trust_grade] ?? 0.8) * (0.6 + 0.4 * f.confidence);
    if (g > 0.05) glow.set(f.id, { id: f.id, glow: g, hop: 0, via: null, reasons, front: false });
  }
  void qTerms;

  // Spread two hops over links (both directions), fading with distance.
  const adj = new Map<string, { to: string; w: number; kind: string }[]>();
  for (const l of mem.links) {
    if (!byId.has(l.src) || !byId.has(l.dst)) continue;
    (adj.get(l.src) ?? adj.set(l.src, []).get(l.src)!).push({ to: l.dst, w: l.strength, kind: l.kind });
    (adj.get(l.dst) ?? adj.set(l.dst, []).get(l.dst)!).push({ to: l.src, w: l.strength, kind: l.kind });
  }
  let frontier = [...glow.values()].filter((l) => l.glow >= LIT_THRESHOLD * 0.8);
  for (let hop = 1; hop <= 2; hop++) {
    const next: Lit[] = [];
    for (const src of frontier) {
      for (const e of adj.get(src.id) ?? []) {
        const f = byId.get(e.to)!;
        const add = src.glow * e.w * DECAY ** hop * (0.5 + 0.5 * f.fresh) * (e.kind === "conflicts_with" ? 1.6 : 1);
        const cur = glow.get(e.to);
        if (!cur || cur.glow < add) {
          const lit: Lit = { id: e.to, glow: Math.max(add, cur?.glow ?? 0), hop: cur && cur.glow >= add ? cur.hop : hop, via: cur && cur.glow >= add ? cur.via : src.id, reasons: [...(cur?.reasons ?? []), `${e.kind} from ${byId.get(src.id)!.title}`], front: false };
          glow.set(e.to, lit);
          next.push(lit);
        }
      }
    }
    frontier = next;
  }

  for (const f of active) {
    if (f.tier === "front_of_mind") {
      const cur = glow.get(f.id);
      glow.set(f.id, { id: f.id, glow: Math.max(cur?.glow ?? 0, LIT_THRESHOLD), hop: cur?.hop ?? 0, via: cur?.via ?? null, reasons: [...(cur?.reasons ?? []), "front of mind"], front: true });
    }
  }
  const all = [...glow.values()].map((l) => ({ ...l, glow: Math.round(Math.min(1, l.glow) * 1000) / 1000 })).sort((a, b) => b.glow - a.glow);
  const lit = all.filter((l) => l.glow >= LIT_THRESHOLD || l.front).slice(0, opts.maxLit ?? 14);
  const tokensSent = lit.reduce((s, l) => s + tokens(textOf(byId.get(l.id)!)), 0);
  const tokensEverything = opts.everythingTokens ?? active.reduce((s, f) => s + tokens(f.original_text), 0);
  return { lit, all, totalGlow: Math.round(lit.reduce((s, l) => s + l.glow, 0) * 1000) / 1000, tokensSent, tokensEverything };
}

function inMemoryText(question: string, frags: Fragment[]) {
  const q = new Set(terms(question).filter((w) => !w.includes(" ")));
  return frags
    .map((f) => {
      const ws = terms(`${f.title} ${textOf(f)}`).filter((w) => !w.includes(" "));
      const hits = ws.filter((w) => q.has(w)).length;
      return { id: f.id, rank: hits / Math.sqrt(ws.length + 1) };
    })
    .filter((h) => h.rank > 0);
}
