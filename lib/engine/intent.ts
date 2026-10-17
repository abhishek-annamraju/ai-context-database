/**
 * Step 1 - teach me what you need. Pure functions over a serialisable state, so the
 * same code runs in the browser (zustand) and on the server (profile, tests).
 *
 * The domain pack supplies the domain; ranking is deterministic. The LLM only
 * rephrases ambiguity questions (server route), never invents domain content.
 */
import type { AmbiguousTerm, CandidateQuestion, DomainPack, Persona } from "../content";

export type Verdict = "yes" | "no" | "sort_of";

export interface IntentState {
  domain: string;
  seeds: string[];
  swipes: Record<string, Verdict>;
  edits: Record<string, string>;
  pinned: Record<string, string>;
  personaDecisions: Record<string, string>;
  customPersonas: Persona[];
  termScore: Record<string, number>;
  personaScore: Record<string, number>;
  rephrased?: Record<string, string>;
}

export interface IntentProfile {
  domain: string;
  domain_name: string;
  app_name: string;
  personas: { id: string; name: string }[];
  confirmed_questions: ConfirmedQuestion[];
  rejected_questions: string[];
  pinned_definitions: { term: string; option: string; label: string; definition: string; concept?: { key: string; payload: Record<string, unknown>; scope?: string } }[];
  priority_terms: string[];
  fragment_types: string[];
  readiness: number;
  closing_line: string;
}

export interface ConfirmedQuestion { id: string; text: string; source: "pasted" | "swipe"; terms: string[]; personas: string[]; edited?: boolean }

export const DECK_SIZE = 12;
const STOP = new Set(
  "a an the of in on for by to and or is are was were what which how many much per each this that last our we do did does with from at as be have has it its me my show give list total all any".split(" "),
);

export function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (let w of text.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)?/g) ?? []) {
    if (STOP.has(w)) continue;
    if (w.length > 4 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
    out.add(w);
  }
  return out;
}

export function phraseHits(text: string, phrases: string[]): number {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9/$\- ]/g, " ")} `;
  return phrases.filter((p) => new RegExp(`(?<![a-z0-9])${p.toLowerCase().replace(/[.*+?^${}()|[\]\\$]/g, "\\$&")}(?![a-z0-9])`).test(t)).length;
}

const sim = (a: string, b: string) => {
  const ta = tokens(a), tb = tokens(b);
  let inter = 0;
  ta.forEach((x) => tb.has(x) && inter++);
  return inter / Math.max(1, new Set([...ta, ...tb]).size);
};

export function guessDomain(texts: string[], packs: DomainPack[]): { domain: string; score: number }[] {
  const blob = texts.join("\n");
  const raw = packs.map((p) => {
    const hits = phraseHits(blob, p.keywords);
    const overlap = Math.max(0, ...p.candidate_questions.map((q) => { let n = 0; tokens(q.text).forEach((w) => tokens(blob).has(w) && n++); return n; }));
    return { domain: p.domain, s: hits + 0.5 * overlap };
  });
  const total = raw.reduce((s, r) => s + r.s, 0);
  return raw
    .map((r) => ({ domain: r.domain, score: total ? Math.round((r.s / total) * 1000) / 1000 : Math.round((1 / raw.length) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score);
}

export const firstGuessLine = (p: DomainPack) => `Looks like ${p.name.toLowerCase()}. Your team cares about ${p.summary}.`;

const termSynonyms = (p: DomainPack, term: string) => [...(p.key_terms.find((t) => t.term === term)?.synonyms ?? []), term.toLowerCase()];

export function initIntent(pack: DomainPack, seeds: string[]): IntentState {
  const st: IntentState = {
    domain: pack.domain, seeds: seeds.map((s) => s.trim()).filter(Boolean), swipes: {}, edits: {}, pinned: {}, personaDecisions: {}, customPersonas: [],
    termScore: Object.fromEntries([...pack.key_terms.map((t) => t.term), ...pack.ambiguous_terms.map((a) => a.term)].map((t) => [t, 0])),
    personaScore: Object.fromEntries(pack.personas.map((p) => [p.id, 0])),
  };
  for (const s of st.seeds) {
    for (const term of Object.keys(st.termScore)) if (phraseHits(s, termSynonyms(pack, term))) st.termScore[term] += 1;
    for (const p of pack.personas) st.personaScore[p.id] += 0.5 * phraseHits(s, p.keywords ?? []);
    const best = [...pack.candidate_questions].sort((a, b) => sim(s, b.text) - sim(s, a.text))[0];
    if (best && sim(s, best.text) > 0.25) for (const pid of best.personas) st.personaScore[pid] += 0.5;
  }
  return st;
}

function cardScore(pack: DomainPack, st: IntentState, q: CandidateQuestion): number {
  const seedSim = Math.max(0, ...st.seeds.map((s) => sim(s, q.text)));
  const persona = q.personas.reduce((s, p) => s + (st.personaScore[p] ?? 0), 0) / Math.max(1, q.personas.length);
  const terms = q.terms.reduce((s, t) => s + (st.termScore[t] ?? 0), 0);
  const text = (id: string) => pack.candidate_questions.find((c) => c.id === id)?.text ?? "";
  const liked = Object.entries(st.swipes).filter(([, v]) => v !== "no").map(([id]) => text(id));
  const disliked = Object.entries(st.swipes).filter(([, v]) => v === "no").map(([id]) => text(id));
  const likeSim = Math.max(0, ...liked.map((t) => sim(t, q.text)));
  const dislikeSim = Math.max(0, ...disliked.map((t) => sim(t, q.text)));
  return 3 * seedSim + 0.6 * persona + 0.5 * terms + 1.5 * likeSim - 1.5 * dislikeSim;
}

/** Unswiped cards, best first; re-ranked after every swipe. */
export function deck(pack: DomainPack, st: IntentState): CandidateQuestion[] {
  const remaining = pack.candidate_questions.filter((q) => !(q.id in st.swipes));
  remaining.sort((a, b) => cardScore(pack, st, b) - cardScore(pack, st, a) || a.id.localeCompare(b.id));
  return remaining.slice(0, Math.max(0, DECK_SIZE - Object.keys(st.swipes).length));
}

export function swipe(pack: DomainPack, st: IntentState, qid: string, verdict: Verdict, edit?: string): IntentState {
  const q = pack.candidate_questions.find((c) => c.id === qid);
  if (!q) throw new Error(`unknown card ${qid}`);
  const w = { yes: 1, sort_of: 0.5, no: -0.7 }[verdict];
  const next: IntentState = structuredClone(st);
  next.swipes[qid] = verdict;
  if (edit?.trim()) next.edits[qid] = edit.trim();
  for (const p of q.personas) next.personaScore[p] = (next.personaScore[p] ?? 0) + w;
  for (const t of q.terms) next.termScore[t] = (next.termScore[t] ?? 0) + w;
  return next;
}

export function confirmedQuestions(pack: DomainPack, st: IntentState): ConfirmedQuestion[] {
  const out: ConfirmedQuestion[] = st.seeds.map((s, i) => ({
    id: `seed${i + 1}`, text: s, source: "pasted", personas: [],
    terms: Object.keys(st.termScore).filter((t) => phraseHits(s, termSynonyms(pack, t))),
  }));
  for (const [qid, v] of Object.entries(st.swipes)) {
    if (v === "no") continue;
    const q = pack.candidate_questions.find((c) => c.id === qid)!;
    out.push({ id: qid, text: st.edits[qid] ?? q.text, source: "swipe", terms: q.terms, personas: q.personas, edited: qid in st.edits });
  }
  return out;
}

export function pendingAmbiguities(pack: DomainPack, st: IntentState): AmbiguousTerm[] {
  return pack.ambiguous_terms
    .filter((a) => !(a.term in st.pinned) && (st.termScore[a.term] ?? 0) > 0)
    .sort((a, b) => (st.termScore[b.term] ?? 0) - (st.termScore[a.term] ?? 0));
}

export function nextAmbiguity(pack: DomainPack, st: IntentState): AmbiguousTerm | null {
  const a = pendingAmbiguities(pack, st)[0];
  if (!a) return null;
  return { ...a, question: st.rephrased?.[a.term] ?? a.question };
}

export function pin(pack: DomainPack, st: IntentState, term: string, optionId: string): IntentState {
  const a = pack.ambiguous_terms.find((x) => x.term === term);
  if (!a || !a.options.some((o) => o.id === optionId)) throw new Error(`unknown option ${term}:${optionId}`);
  return { ...st, pinned: { ...st.pinned, [term]: optionId } };
}

export function pinnedDefinitions(pack: DomainPack, st: IntentState): IntentProfile["pinned_definitions"] {
  return Object.entries(st.pinned).map(([term, oid]) => {
    const o = pack.ambiguous_terms.find((a) => a.term === term)!.options.find((x) => x.id === oid)!;
    return { term, option: oid, label: o.label, definition: o.definition, concept: o.concept };
  });
}

export function suggestedPersonas(pack: DomainPack, st: IntentState, threshold = 1): Persona[] {
  return [...pack.personas]
    .sort((a, b) => (st.personaScore[b.id] ?? 0) - (st.personaScore[a.id] ?? 0))
    .filter((p) => (st.personaScore[p.id] ?? 0) >= threshold && !(p.id in st.personaDecisions));
}

export function personaLine(pack: DomainPack, st: IntentState): string | null {
  const names = suggestedPersonas(pack, st).slice(0, 2).map((p) => p.name.toLowerCase());
  if (!names.length) return null;
  return `This sounds like ${names.map((n) => `${/^[aeiou]/.test(n) ? "an" : "a"} ${n}`).join(" and ")}.`;
}

export const decidePersona = (st: IntentState, pid: string, decision: "accepted" | "rejected"): IntentState => ({ ...st, personaDecisions: { ...st.personaDecisions, [pid]: decision } });
export const mergePersonas = (st: IntentState, keep: string, drop: string): IntentState => ({ ...st, personaDecisions: { ...st.personaDecisions, [keep]: "accepted", [drop]: `merged:${keep}` } });
export function addPersona(st: IntentState, name: string, description = ""): IntentState {
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  return { ...st, customPersonas: [...st.customPersonas.filter((p) => p.id !== id), { id, name, description, custom: true }], personaDecisions: { ...st.personaDecisions, [id]: "accepted" } };
}

export function acceptedPersonas(pack: DomainPack, st: IntentState): Persona[] {
  return Object.entries(st.personaDecisions)
    .filter(([, d]) => d === "accepted")
    .map(([pid]) => pack.personas.find((p) => p.id === pid) ?? st.customPersonas.find((p) => p.id === pid)!)
    .filter(Boolean);
}

export function readiness(pack: DomainPack, st: IntentState): number {
  const confirmed = confirmedQuestions(pack, st).length;
  const pinnedN = Object.keys(st.pinned).length;
  const relevant = pendingAmbiguities(pack, st).length + pinnedN;
  const r = 0.4 * Math.min(1, confirmed / 6) + 0.3 * (relevant ? pinnedN / relevant : 0) + 0.15 * Math.min(1, acceptedPersonas(pack, st).length) + 0.15 * Math.min(1, Object.keys(st.swipes).length / 10);
  return Math.round(r * 1000) / 1000;
}

export function priorityTerms(st: IntentState): string[] {
  return Object.entries(st.termScore)
    .map(([t, s]) => [t, s + (t in st.pinned ? 2 : 0)] as const)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([t]) => t);
}

export function closingLine(pack: DomainPack, st: IntentState): string {
  const top = priorityTerms(st).slice(0, 3);
  if (!top.length) return "Tell me a little more and I'll know where to look first.";
  const care = (term: string) => {
    if (!(term in st.pinned)) return term;
    const o = pack.ambiguous_terms.find((a) => a.term === term)!.options.find((x) => x.id === st.pinned[term])!;
    return term === "report day" ? `the ${o.label.split(" ")[0]} report day` : `${term} (${o.label.split(" (")[0].toLowerCase()})`;
  };
  const hints = [...new Set(top.map((t) => pack.extraction_hints?.[t]).filter(Boolean))] as string[];
  return `Because you care about ${top.slice(0, 2).map(care).join(" and ")}, I'll look for ${hints.slice(0, 2).join(" and ") || `anything that defines ${top[0]}`} first.`;
}

export interface MapNode { id: string; label: string; kind: "domain" | "persona" | "question" | "term"; status: "confirmed" | "suggested" | "pending" | "rejected" }

export function intentMap(pack: DomainPack, st: IntentState): { nodes: MapNode[]; edges: [string, string][] } {
  const nodes: MapNode[] = [{ id: "domain", label: pack.name, kind: "domain", status: "confirmed" }];
  const edges: [string, string][] = [];
  for (const p of [...pack.personas, ...st.customPersonas]) {
    const d = st.personaDecisions[p.id];
    nodes.push({ id: `p:${p.id}`, label: p.name, kind: "persona", status: d === "accepted" ? "confirmed" : d ? "rejected" : (st.personaScore[p.id] ?? 0) >= 1 ? "suggested" : "pending" });
    edges.push(["domain", `p:${p.id}`]);
  }
  const bestPersona = (text: string) =>
    [...pack.personas].sort((a, b) => phraseHits(text, b.keywords ?? []) + 0.01 * (st.personaScore[b.id] ?? 0) - (phraseHits(text, a.keywords ?? []) + 0.01 * (st.personaScore[a.id] ?? 0)))[0].id;
  for (const q of confirmedQuestions(pack, st)) {
    nodes.push({ id: `q:${q.id}`, label: q.text, kind: "question", status: "confirmed" });
    for (const pid of q.personas.length ? q.personas : [bestPersona(q.text)]) edges.push([`p:${pid}`, `q:${q.id}`]);
    for (const t of q.terms) edges.push([`q:${q.id}`, `t:${t}`]);
  }
  for (const [qid, v] of Object.entries(st.swipes)) {
    if (v !== "no") continue;
    const q = pack.candidate_questions.find((c) => c.id === qid)!;
    nodes.push({ id: `q:${qid}`, label: q.text, kind: "question", status: "rejected" });
    for (const pid of q.personas) edges.push([`p:${pid}`, `q:${qid}`]);
  }
  const terms = new Set([...edges.filter(([, b]) => b.startsWith("t:")).map(([, b]) => b.slice(2)), ...Object.keys(st.pinned)]);
  for (const t of [...terms].sort()) {
    nodes.push({ id: `t:${t}`, label: t, kind: "term", status: t in st.pinned ? "confirmed" : "pending" });
    if (t in st.pinned && !edges.some(([, b]) => b === `t:${t}`)) edges.push(["domain", `t:${t}`]);
  }
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, edges: edges.filter(([a, b]) => ids.has(a) && ids.has(b)) };
}

export function profile(pack: DomainPack, st: IntentState): IntentProfile {
  return {
    domain: pack.domain, domain_name: pack.name, app_name: pack.app_name,
    personas: acceptedPersonas(pack, st).map((p) => ({ id: p.id, name: p.name })),
    confirmed_questions: confirmedQuestions(pack, st),
    rejected_questions: Object.entries(st.swipes).filter(([, v]) => v === "no").map(([k]) => k),
    pinned_definitions: pinnedDefinitions(pack, st),
    priority_terms: priorityTerms(st),
    fragment_types: (pack.fragment_types ?? ["definition", "rule", "mapping", "value_set", "exception", "tribal_fact"]).filter((t) => t !== "learned_rule"),
    readiness: readiness(pack, st),
    closing_line: closingLine(pack, st),
  };
}
