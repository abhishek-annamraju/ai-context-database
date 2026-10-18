/**
 * The first draft of a workspace's context database. It comes from the domain and from what
 * people said in Step 1, not from documents: the industry template, the focus areas, the
 * questions, the meanings pinned or left open, and the roles. Every item records why it exists.
 */
import type { DomainPack, ModelTemplate } from "../content";
import type { IntentProfile } from "../engine/intent";
import { withDefaults } from "./defaults";
import { expandSections } from "./sections";
import type { Alternative, ContextItem, ContextModel, Criticality, ModelLink, ModelLinkKind, Origin } from "./types";

type Row = Record<string, unknown>;
const str = (v: unknown) => (v === undefined || v === null ? undefined : String(v));
const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const CRIT: Criticality[] = ["low", "medium", "high", "critical"];
const raise = (a: Criticality, b: Criticality) => (CRIT.indexOf(b) > CRIT.indexOf(a) ? b : a);
const familyOfKey = (key: string) => (key.startsWith("metric.") ? "metric" : key.startsWith("rule.") || key.startsWith("exception.") || key.startsWith("mapping.") || key.startsWith("fact.") ? "rule" : key.startsWith("doc.") ? "document_class" : key.startsWith("entity.") ? "entity" : key.startsWith("field.") ? "field" : "concept");

export interface SeedInput {
  pack: DomainPack;
  template: ModelTemplate | null;
  profile: IntentProfile | null;
  /** Concept scope -> persona id (e.g. finance -> finance_analyst). */
  scopePersona?: Record<string, string>;
  now?: string;
}

export function draftModel({ pack, template, profile, scopePersona = {}, now = new Date().toISOString().slice(0, 10) }: SeedInput): ContextModel {
  const items = new Map<string, ContextItem>();
  const links: ModelLink[] = [];
  const personaName = (id?: string) => (id ? pack.personas.find((p) => p.id === id)?.name ?? id : undefined);
  const T: Origin = { kind: "template", ref: pack.domain, note: `${pack.name} industry standard: a default that your documents will refine` };

  const add = (it: Omit<ContextItem, "status" | "version" | "origins" | "required" | "criticality"> & Partial<ContextItem>) => {
    const prev = items.get(it.id);
    if (prev) return prev;
    const item: ContextItem = { status: "draft", version: 1, origins: [T], required: false, criticality: "medium", time: { recordedAt: now }, ...it };
    items.set(item.id, item);
    return item;
  };
  const link = (src: string, dst: string, kind: ModelLinkKind, note?: string) => {
    if (src !== dst && !links.some((l) => l.src === src && l.dst === dst && l.kind === kind)) links.push({ src, dst, kind, status: "active", note });
  };
  const origin = (it: ContextItem, o: Origin) => {
    if (!it.origins.some((x) => x.kind === o.kind && x.ref === o.ref)) it.origins.push(o);
  };

  // 1. Industry template (the core entries, then the industry library).
  const lib = new Set<string>();
  const owner = (r: Row) => personaName(str(r.owner_role));
  const topicOf = (r: Row) => str(r.topic) ?? list(r.areas)[0];
  const base = (r: Row, category: string) => {
    if (r.library) lib.add(String(r.id));
    return {
      owner: owner(r),
      classification: { domain: pack.domain, category, topic: topicOf(r) },
      meaning: { synonyms: list(r.synonyms), abbreviations: list(r.abbreviations), ...(category === "term" ? { examples: list(r.example ? [r.example] : []), misunderstandings: list(r.misunderstanding ? [r.misunderstanding] : []) } : {}) },
      usage: { searchTerms: list(r.synonyms) },
    };
  };
  for (const d of (template?.documents ?? []) as Row[]) {
    add({
      ...base(d, "document"), id: String(d.id), family: "document_class", name: String(d.name), description: str(d.description),
      criticality: (str(d.criticality) as Criticality) ?? "medium", importance: { areas: list(d.areas) },
      spec: { sections: Array.isArray(d.sections) ? d.sections : [], freshness_days: d.freshness_days },
      time: { recordedAt: now, reviewEveryDays: d.freshness_days ? Number(d.freshness_days) : undefined },
    });
  }
  for (const e of (template?.entities ?? []) as Row[]) {
    add({ ...base(e, "entity"), id: String(e.id), family: "entity", name: String(e.name), description: str(e.description), spec: { id_pattern: str(e.id_pattern), example: str(e.example), table: str(e.table) } });
    for (const r of (e.relations ?? []) as Row[]) link(String(e.id), String(r.to), (str(r.kind) as ModelLinkKind) ?? "related_to", str(r.note));
  }
  for (const f of (template?.fields ?? []) as Row[]) {
    const alts = ((f.alternatives ?? []) as Row[]).map((a) => [a.name, a.unit && `(${a.unit}`, a.conversion && `${a.conversion}`, a.unit && ")"].filter(Boolean).join(" ").replace("( ", "(").replace(" )", ")"));
    const b = base(f, "field");
    add({ ...b, id: String(f.id), family: "field", name: String(f.name), description: str(f.description), spec: { ...(f.example !== undefined ? { example: str(f.example) } : {}), type: str(f.type), unit: str(f.unit), alternatives: alts, columns: ((f.alternatives ?? []) as Row[]).map((a) => String(a.name)), entity: str(f.entity), ...(f.allowed_values ? { allowed_values: list(f.allowed_values) } : {}) } });
    if (f.entity) link(String(f.id), String(f.entity), "applies_to");
  }
  for (const r of (template?.rules ?? []) as Row[]) {
    const b = base(r, "rule");
    add({ ...b, id: String(r.id), family: "rule", subtype: str(r.subtype) ?? "rule", name: String(r.name), description: str(r.rationale) ? `${str(r.statement)} ${str(r.rationale)}` : undefined, keys: list(r.keys), spec: { statement: str(r.statement), term: str(r.term), ...(r.rationale ? { rationale: str(r.rationale) } : {}) }, classification: { ...b.classification, topic: str(r.topic) } });
    for (const a of list(r.applies_to)) link(String(r.id), a, "applies_to");
  }
  for (const m of (template?.metrics ?? []) as Row[]) {
    add({ ...base(m, "metric"), id: String(m.id), family: "metric", name: String(m.name), description: str(m.description), keys: list(m.keys), spec: { formula: str(m.formula), grain: str(m.grain), unit: str(m.unit), term: str(m.term), depends_on: list(m.depends_on), ...(m.direction ? { direction: str(m.direction) } : {}) } });
    for (const d of list(m.depends_on)) link(String(m.id), d, "derives_from");
  }
  for (const p of (template?.processes ?? []) as Row[]) {
    add({ ...base(p, "process"), id: String(p.id), family: "process", name: String(p.name), description: str(p.description), spec: { states: list(p.states), entity: str(p.entity) } });
    if (p.entity) link(String(p.id), String(p.entity), "applies_to");
  }
  for (const c of (template?.concepts ?? []) as Row[]) {
    const b = base(c, "term");
    add({ ...b, id: String(c.id), family: "concept", subtype: "term", name: String(c.name).charAt(0).toUpperCase() + String(c.name).slice(1), meaning: { ...b.meaning, definition: str(c.definition) ?? str(c.description) }, usage: { searchTerms: list(c.synonyms) } });
  }

  // 2. Key terms: attach to the item that already carries the term, otherwise a concept.
  const byTerm = (term: string) => [...items.values()].find((i) => String(i.spec?.term ?? "").toLowerCase() === term.toLowerCase() || (i.family === "entity" && i.name.toLowerCase() === term.toLowerCase()));
  for (const k of pack.key_terms) {
    const it = byTerm(k.term) ?? add({ id: `term.${slug(k.term)}`, family: "concept", subtype: "term", name: k.term[0].toUpperCase() + k.term.slice(1), classification: { domain: pack.domain } });
    it.meaning = { ...it.meaning, synonyms: [...new Set([...(it.meaning?.synonyms ?? []), ...k.synonyms])] };
    it.usage = { ...it.usage, searchTerms: [...new Set([...(it.usage?.searchTerms ?? []), k.term, ...k.synonyms])] };
    it.criticality = raise(it.criticality, k.priority === "high" ? "high" : k.priority === "low" ? "low" : "medium");
    if (it.family !== "concept") it.label = k.term;
  }

  // 3. Roles.
  for (const p of pack.personas) {
    add({ id: `role.${p.id}`, family: "role", name: p.name, description: p.description, usage: { searchTerms: p.keywords ?? [] } });
  }

  // 4. Terms with more than one meaning: structured alternatives on the item they define.
  const termItem = new Map<string, ContextItem>();
  for (const a of pack.ambiguous_terms) {
    const key = a.options.find((o) => o.concept?.key)?.concept?.key ?? `term.${slug(a.term)}`;
    const it = items.get(key) ?? add({ id: key, family: familyOfKey(key), subtype: familyOfKey(key) === "concept" ? "term" : undefined, name: a.term[0].toUpperCase() + a.term.slice(1) });
    termItem.set(a.term, it);
    const scoped = a.options.some((o) => o.concept?.scope);
    const alternatives: Alternative[] = a.options.map((o) => ({
      id: o.id, label: o.label, definition: o.definition, status: "open",
      relation: o.concept?.scope ? "scoped_variant" : "competing", scope: o.concept?.scope,
    }));
    it.ambiguity = { alternatives, question: a.question.replace(/\*/g, ""), resolution: "open", criteria: scoped ? "Each team keeps its own meaning; answers must say which one they use." : "Pick the meaning your team uses; the other is recorded as rejected." };
    it.meaning = { ...it.meaning, synonyms: [...new Set([...(it.meaning?.synonyms ?? []), a.term])] };
    it.usage = { ...it.usage, clarifyWhen: [`The question uses "${a.term}" and the meaning isn't settled`], abstainWhen: [`"${a.term}" has competing meanings and no default is set`] };
    if (scoped) it.scope = { ...it.scope, teams: a.options.map((o) => o.concept?.scope).filter(Boolean) as string[], roles: a.options.map((o) => personaName(scopePersona[o.concept?.scope ?? ""])).filter(Boolean) as string[] };
    it.criticality = raise(it.criticality, "high");
  }

  // 5. Step 1: pinned and open meanings, focus areas, questions, roles.
  if (profile) {
    for (const p of profile.pinned_definitions) {
      const it = termItem.get(p.term);
      if (!it?.ambiguity) continue;
      for (const alt of it.ambiguity.alternatives) {
        if (alt.id === p.option) alt.status = "chosen";
        else if (alt.relation === "competing") (alt.status = "rejected"), (alt.reason = `Your team chose "${p.label}" in Step 1.`);
        else alt.status = "candidate";
      }
      it.ambiguity.resolution = it.ambiguity.alternatives.some((x) => x.relation === "scoped_variant") ? "scoped" : "resolved";
      it.ambiguity.resolvedWith = p.option;
      if (p.concept?.scope) it.ambiguity.defaultScope = p.concept.scope;
      it.meaning = { ...it.meaning, definition: p.definition };
      it.usage = { ...it.usage, abstainWhen: [] };
      origin(it, { kind: "pinned", ref: p.term, note: `You chose "${p.label}" in Step 1` });
    }
    for (const term of profile.unresolved_terms) {
      const it = termItem.get(term);
      if (!it?.ambiguity) continue;
      it.learning = { ...it.learning, openQuestions: [...(it.learning?.openQuestions ?? []), it.ambiguity.question ?? `What does "${term}" mean?`] };
      origin(it, { kind: "pinned", ref: term, note: `Left open in Step 1 ("it depends")` });
    }
    const areas = profile.subdomains.map((s) => s.id);
    for (const sd of pack.subdomains ?? []) {
      if (!areas.includes(sd.id)) continue;
      for (const it of items.values()) {
        const hit = it.importance?.areas?.includes(sd.id) || sd.terms.some((t) => matchesTerm(it, t));
        if (!hit) continue;
        if (!lib.has(it.id)) it.criticality = raise(it.criticality, it.family === "document_class" && it.criticality === "critical" ? "critical" : "high");
        it.importance = { ...it.importance, areas: [...new Set([...(it.importance?.areas ?? []), sd.id])] };
        origin(it, { kind: "focus_area", ref: sd.id, note: `Focus area: ${sd.label}` });
      }
    }
    for (const q of profile.confirmed_questions) {
      const direct = [...items.values()].filter((it) => q.terms.some((t) => matchesTerm(it, t)) || (!lib.has(it.id) && mentions(q.text, it)));
      // What a question needs, it needs together: dependencies, the rules that govern an item,
      // and items that carry it under another name. Walk a few levels, once per item.
      const seen = new Set<string>();
      const need = (it: ContextItem, via: ContextItem | null, depth: number) => {
        if (seen.has(it.id) || depth > 3) return;
        seen.add(it.id);
        it.required = true;
        it.usage = { ...it.usage, questions: [...new Set([...(it.usage?.questions ?? []), q.text])] };
        origin(it, { kind: "question", ref: q.id, note: via ? `Needed (through ${via.name}) for: ${q.text}` : `Needed for: ${q.text}` });
        const next = [
          ...links.filter((l) => l.src === it.id && (l.kind === "derives_from" || (l.kind === "applies_to" && it.family === "rule"))).map((l) => items.get(l.dst)),
          ...links.filter((l) => l.dst === it.id && l.kind === "applies_to" && items.get(l.src)?.family === "rule").map((l) => items.get(l.src)),
          ...[...items.values()].filter((x) => x.keys?.includes(it.id)),
        ];
        for (const n of next) if (n && n.family !== "role" && n.family !== "document_class") need(n, it, depth + 1);
      };
      for (const it of direct) need(it, null, 0);
    }
    for (const p of profile.personas) {
      const it = items.get(`role.${p.id}`) ?? add({ id: `role.${slug(p.id)}`, family: "role", name: p.name, description: "Added in Step 1." });
      origin(it, { kind: "role", ref: p.id, note: "You chose this role in Step 1" });
      it.criticality = raise(it.criticality, "high");
    }
  }
  // Critical document classes are required; rules and metrics on a required item are too.
  for (const it of items.values()) if (it.family === "document_class" && it.criticality === "critical") it.required = true;

  // Owners: a scoped term is owned by the role of its default scope; otherwise keep blank (a gap).
  for (const it of items.values()) {
    if (!it.owner && it.ambiguity?.defaultScope) it.owner = personaName(scopePersona[it.ambiguity.defaultScope]);
  }
  // A template relationship to something that isn't in this model is dropped, not left dangling.
  const kept = links.filter((l) => items.has(l.src) && items.has(l.dst));
  for (const it of items.values()) if (Array.isArray(it.spec?.depends_on)) it.spec!.depends_on = (it.spec!.depends_on as string[]).filter((d) => items.has(d));
  // Document classes are made of sections (subclasses), each stating some items.
  const pool = [...items.values()];
  for (const it of pool) {
    if (it.family !== "document_class") continue;
    const secs = expandSections(it, it.spec?.sections, pool);
    it.spec = { ...it.spec, sections: secs };
    for (const id of [...new Set(secs.flatMap((x) => x.states))].slice(0, 12)) addLink(kept, it.id, id, "states", secs.find((x) => x.states.includes(id))?.name);
  }
  deriveLinks(pool, kept);
  // Every item starts complete: whatever the template and Step 1 left blank gets the industry default.
  const model = { domain: pack.domain, items: [...items.values()].sort(byFamilyThenName), links: kept };
  for (const it of model.items) withDefaults(it, model, { pack, now, personaName });
  return model;
}

const ORDER = ["concept", "document_class", "entity", "field", "rule", "metric", "process", "role"];
export const byFamilyThenName = (a: ContextItem, b: ContextItem) => (ORDER.indexOf(a.family) - ORDER.indexOf(b.family)) || a.name.localeCompare(b.name);

/** Does this item stand for this term (its name, label, term, or a synonym)? */
export function matchesTerm(it: ContextItem, term: string): boolean {
  const t = term.toLowerCase();
  return [it.name, it.label, it.spec?.term, ...(it.meaning?.synonyms ?? [])].some((x) => typeof x === "string" && x.toLowerCase() === t);
}
function mentions(text: string, it: ContextItem): boolean {
  if (it.family === "role" || it.family === "document_class") return false;
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ")} `;
  return [it.label, it.spec?.term, ...(it.meaning?.synonyms ?? []), it.family === "entity" ? it.name : undefined].some((x) => typeof x === "string" && (x.length > 3 || it.family === "entity") && t.includes(` ${x.toLowerCase()} `));
}

const LINKED = new WeakMap<ModelLink[], Set<string>>();
function addLink(links: ModelLink[], src: string, dst: string, kind: ModelLinkKind, note?: string) {
  let seen = LINKED.get(links);
  if (!seen) LINKED.set(links, (seen = new Set(links.map((l) => `${l.src}|${l.dst}`))));
  if (src === dst || seen.has(`${src}|${dst}`)) return;
  seen.add(`${src}|${dst}`);
  links.push({ src, dst, kind, status: "active", note });
}

/**
 * Relationships the content implies: a concept defines the rules, metrics and fields whose
 * text names it. Whole words only, and capped both ways so the graph shows structure, not noise.
 */
function deriveLinks(items: ContextItem[], links: ModelLink[]) {
  const concepts = items.filter((i) => i.family === "concept" && i.name.length >= 4);
  const targets = items.filter((i) => ["rule", "metric", "field", "entity"].includes(i.family));
  const perTarget = new Map<string, number>();
  for (const c of concepts) {
    const names = [c.name, ...(c.meaning?.synonyms ?? [])].filter((n) => n.length >= 5).map((n) => n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!names.length) continue;
    const re = new RegExp(`\\b(?:${names.join("|")})\\b`, "i");
    let n = 0;
    for (const t of targets) {
      if (n >= 6) break;
      if ((perTarget.get(t.id) ?? 0) >= 3) continue;
      const text = `${t.name.replace(/_/g, " ")} ${t.spec?.term ?? ""} ${t.spec?.statement ?? ""} ${t.spec?.formula ?? ""}`;
      if (!re.test(text)) continue;
      addLink(links, c.id, t.id, "defines");
      perTarget.set(t.id, (perTarget.get(t.id) ?? 0) + 1);
      n++;
    }
  }
}
