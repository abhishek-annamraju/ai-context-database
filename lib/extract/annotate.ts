/**
 * Step 4 - extracted information in the context database's terms. Each extracted piece is
 * placed in the six context database areas through links that already exist: the item it is
 * filed under, the document class of its source document, that item's own relationships, and
 * record IDs or column names that literally appear in its source passage. Nothing is guessed:
 * a piece with no such link is "not linked yet". Database rows are read as they are and
 * annotated through the database's field mappings, entity ID patterns and rules.
 */
import type { DocMeta } from "../content";
import type { Catalog } from "../engine/catalog";
import type { Fragment } from "../engine/types";
import { classifyDocument } from "../model/evidence";
import { CARDS, FAMILIES, type ContextItem, type ContextModel } from "../model/types";

export interface Ref { id: string; name: string; family: string }
export interface Annotation {
  /** The context database areas this piece belongs to (families), first the one it's filed under. */
  areas: string[];
  item: Ref | null;
  docClass: Ref | null;
  /** Items one relationship away from the filed item (entities, fields, metrics, concepts, rules). */
  related: (Ref & { via: string })[];
  /** Record IDs and column names that literally appear in the source passage. */
  mentions: { entities: { value: string; entity: Ref }[]; fields: { column: string; field: Ref | null }[] };
  location: { doc: string; title: string; lines: [number, number] } | null;
}

export const AREAS = CARDS.map((f) => ({ family: f, label: FAMILIES[f].label }));
const ref = (i: ContextItem): Ref => ({ id: i.id, name: i.label ?? i.name, family: i.family });

/** Matchers for the entities whose ID pattern names records (it needs a digit, so it can't match ordinary words). */
export function entityMatchers(model: ContextModel | null) {
  return (model?.items ?? []).filter((i) => i.family === "entity" && i.status !== "deprecated" && typeof i.spec?.id_pattern === "string" && /\\d|\[0-9/.test(String(i.spec.id_pattern))).flatMap((e) => {
    try { return [{ entity: e, re: new RegExp(`(?<![A-Za-z0-9-])(?:${e.spec!.id_pattern})(?![A-Za-z0-9])`, "g") }]; } catch { return []; }
  });
}

export function annotate(fragments: Fragment[], model: ContextModel | null, filing: Record<string, { id: string; name: string } | null>, docs: DocMeta[], docText: (id: string) => string, cat: Catalog | null): Record<string, Annotation> {
  const items = new Map((model?.items ?? []).map((i) => [i.id, i]));
  const classes = (model?.items ?? []).filter((i) => i.family === "document_class" && i.status !== "deprecated");
  const matchers = entityMatchers(model);
  const columns = new Set(cat?.columns.map((c) => c.name) ?? []);
  const fieldOf = new Map<string, ContextItem>();
  for (const i of model?.items ?? []) if (i.family === "field") for (const c of [i.name, ...((i.spec?.columns as string[] | undefined) ?? [])]) if (!fieldOf.has(c)) fieldOf.set(c, i);
  const lineStarts = new Map<string, number[]>();
  const linesOf = (doc: string, start: number, end: number): [number, number] => {
    let ls = lineStarts.get(doc);
    if (!ls) { ls = [0]; const t = docText(doc); for (let i = 0; i < t.length; i++) if (t[i] === "\n") ls.push(i + 1); lineStarts.set(doc, ls); }
    const line = (o: number) => { let k = 0; while (k + 1 < ls!.length && ls![k + 1] <= o) k++; return k + 1; };
    return [line(start), line(Math.max(start, end - 1))];
  };

  const out: Record<string, Annotation> = {};
  for (const f of fragments) {
    const filed = filing[f.id] ? items.get(filing[f.id]!.id) : undefined;
    const doc = docs.find((d) => d.id === f.source_id);
    const cls = doc ? classifyDocument(doc, classes) : null;
    const related: (Ref & { via: string })[] = [];
    if (filed && model) {
      for (const l of model.links) {
        const other = l.src === filed.id ? l.dst : l.dst === filed.id ? l.src : null;
        const it = other ? items.get(other) : undefined;
        if (it && ["entity", "field", "metric", "concept", "rule"].includes(it.family) && !related.some((r) => r.id === it.id)) related.push({ ...ref(it), via: l.kind });
      }
    }
    const text = f.original_text;
    const ents: Annotation["mentions"]["entities"] = [];
    for (const m of matchers) for (const v of new Set(text.match(m.re) ?? [])) if (!ents.some((e) => e.value === v)) ents.push({ value: v, entity: ref(m.entity) });
    const cols = [...new Set((text.match(/[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+/g) ?? []).filter((c) => columns.has(c)))];
    const fields = cols.map((c) => ({ column: c, field: fieldOf.has(c) ? ref(fieldOf.get(c)!) : null }));
    const areas = [...new Set([filed?.family, cls ? "document_class" : undefined, ...related.map((r) => r.family), ents.length ? "entity" : undefined, fields.some((x) => x.field) ? "field" : undefined].filter((x): x is string => !!x && (CARDS as readonly string[]).includes(x)))];
    out[f.id] = {
      areas, item: filed ? ref(filed) : null, docClass: cls ? ref(cls) : null, related: related.slice(0, 8),
      mentions: { entities: ents.slice(0, 8), fields: fields.slice(0, 8) },
      location: f.source_span && doc ? { doc: doc.id, title: doc.title, lines: linesOf(doc.id, f.source_span.start, f.source_span.end) } : doc ? { doc: doc.id, title: doc.title, lines: [0, 0] } : null,
    };
  }
  return out;
}

export interface RowView {
  table: string;
  total: number;
  offset: number;
  idColumn: string | null;
  entity: Ref | null;
  columns: { name: string; type: string; field: Ref | null; unit: string | null }[];
  rules: { id: string; name: string; statement: string; via: string }[];
  rows: { values: Record<string, unknown>; entities: { column: string; value: string; entity: Ref }[] }[];
}

/** Rows of one table as they are, with what the context database says about each column and value. */
export function annotateRows(table: string, rows: Record<string, unknown>[], total: number, offset: number, cat: Catalog, model: ContextModel | null): RowView {
  const items = model?.items ?? [];
  const cols = cat.byTable[table] ?? [];
  const fieldFor = (c: string) => items.find((i) => i.family === "field" && i.status !== "deprecated" && (((i.spec?.columns as string[] | undefined) ?? []).includes(c) || i.name === c));
  const columns = cols.map((c) => { const f = fieldFor(c.name); return { name: c.name, type: c.type, field: f ? ref(f) : null, unit: f?.spec?.unit ? String(f.spec.unit) : null }; });
  const idColumn = cols.find((c) => c.name.endsWith("_id"))?.name ?? null;
  // Several entities can live in one table (a well and its field); the one named by the ID column is the row's.
  const owners = items.filter((i) => i.family === "entity" && i.spec?.table === table && i.status !== "deprecated");
  const entity = owners.find((i) => idColumn === `${i.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_id`) ?? owners[0];
  const targets = new Set([entity?.id, ...columns.map((c) => c.field?.id)].filter(Boolean) as string[]);
  const rules = (model?.links ?? []).filter((l) => l.kind === "applies_to" && targets.has(l.dst)).map((l) => ({ rule: items.find((i) => i.id === l.src), via: l.dst }))
    .filter((x): x is { rule: ContextItem; via: string } => !!x.rule && x.rule.family === "rule" && x.rule.status !== "deprecated")
    .map((x) => ({ id: x.rule.id, name: x.rule.name, statement: String(x.rule.spec?.statement ?? ""), via: items.find((i) => i.id === x.via)?.name ?? x.via }));
  const matchers = entityMatchers(model);
  return {
    table, total, offset, idColumn, entity: entity ? ref(entity) : null, columns, rules: [...new Map(rules.map((r) => [r.id, r])).values()].slice(0, 12),
    rows: rows.map((values) => ({
      values,
      entities: cols.filter((c) => typeof values[c.name] === "string").flatMap((c) => {
        const v = String(values[c.name]);
        const m = matchers.find((x) => { x.re.lastIndex = 0; const hit = x.re.exec(v); return !!hit && hit[0] === v; });
        return m ? [{ column: c.name, value: v, entity: ref(m.entity) }] : [];
      }),
    })),
  };
}
