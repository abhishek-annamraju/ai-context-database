/**
 * The bridge between a demo's facts and the app's retrieval engine. A demo describes each fact
 * (its text, the words that should light it up, the groups it belongs to); this turns them into
 * engine fragments, links facts that share a group, and recalls the facts a request lights up
 * with `retrieve()`, including the engine's own token counts. Runs in the browser and in tests;
 * it never touches the database.
 */
import { embed } from "../engine/embed";
import { retrieve, type Lit } from "../engine/retrieve";
import type { Route } from "../engine/router";
import type { Memory } from "../engine/store";
import type { Fragment, FragmentType, Link } from "../engine/types";

export interface StoreFact {
  id: string;
  /** Short label (the fragment's title and lean text). */
  title: string;
  /** The exact passage the fact came from. */
  text: string;
  type: FragmentType;
  section: string;
  subject: string;
  scope: string | null;
  /** Words or phrases in a request that should light this fact up. */
  triggers: string[];
  /** Facts in the same group are linked, so retrieval spreads between them. */
  groups: string[];
  source: string;
  span: { start: number; end: number } | null;
  trust: Fragment["trust_grade"];
  /** Company-wide rules stay in mind for every request. */
  alwaysOn: boolean;
  owner: string;
}

function fragmentOf(f: StoreFact): Fragment {
  return {
    id: f.id, type: f.type, section: f.section, subject: f.subject, key: f.id, title: f.title,
    original_text: f.text, lean_text: f.title, use_lean: false, payload: { triggers: f.triggers },
    source_id: f.source, source_span: f.span ? { doc: f.source, ...f.span } : null, owner: f.owner, trust_grade: f.trust,
    confidence: 1, scope: f.scope, valid_from: null, valid_to: null, version: 1, status: "active",
    established: 1, fresh: 1, tier: f.alwaysOn ? "front_of_mind" : "dormant", use_count: 0, last_used_at: null,
  };
}

/** Facts that share a group are used together. */
function linksOf(facts: StoreFact[]): Link[] {
  const groups = new Map<string, string[]>();
  for (const f of facts) for (const g of f.groups) (groups.get(g) ?? groups.set(g, []).get(g)!).push(f.id);
  const seen = new Set<string>();
  const links: Link[] = [];
  for (const ids of groups.values()) {
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = `${ids[i]}|${ids[j]}`;
      if (seen.has(k)) continue;
      seen.add(k);
      links.push({ src: ids[i], dst: ids[j], kind: "co_used", strength: 0.9 });
    }
  }
  return links;
}

export function memoryOf(facts: StoreFact[]): Memory {
  const fragments = facts.map(fragmentOf);
  return {
    fragments,
    links: linksOf(facts),
    vectors: new Map(fragments.map((fr) => [fr.id, embed(`${fr.title} ${fr.original_text} ${(fr.payload.triggers as string[]).join(" ")}`)])),
    resolutions: [],
  };
}

export interface Recall { lit: Lit[]; known: Set<string>; tokensSent: number; tokensEverything: number }

/** The facts a request lights up, through the app's retrieval engine. `entities` are upper-case names the router would have found. */
export function recallFacts(memory: Memory, request: string, entities: string[] = [], maxLit = 80): Recall {
  const route: Route = { class: "fuzzy", store: "text", sections: [], temporal: false, entities, reason: "a demo request" };
  try {
    const r = retrieve(request, memory, route, { maxLit });
    return { lit: r.lit, known: new Set(r.lit.map((l) => l.id)), tokensSent: r.tokensSent, tokensEverything: r.tokensEverything };
  } catch {
    // Older browsers without regex lookbehind: fall back to term matching alone.
    const t = ` ${request.toLowerCase()} `;
    const hit = memory.fragments.filter((fr) => fr.tier === "front_of_mind" || (fr.payload.triggers as string[]).some((w) => t.includes(` ${w}`)));
    const tokens = (s: string) => Math.ceil(s.length / 4);
    return {
      lit: hit.map((fr) => ({ id: fr.id, glow: 1, hop: 0, via: null, reasons: ["term"], front: false })), known: new Set(hit.map((fr) => fr.id)),
      tokensSent: hit.reduce((n, fr) => n + tokens(fr.original_text), 0), tokensEverything: memory.fragments.reduce((n, fr) => n + tokens(fr.original_text), 0),
    };
  }
}
