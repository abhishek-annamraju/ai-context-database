/**
 * Evidence for model items, joined at read time from what actually exists: extracted
 * fragments (with their exact source passage), columns in the connected database, and
 * registered documents classified into document classes. Nothing is claimed that hasn't
 * happened: before extraction, concepts and rules simply have no source evidence yet.
 */
import type { DocMeta } from "../content";
import type { Catalog } from "../engine/catalog";
import type { Fragment } from "../engine/types";
import type { ContextItem, ContextModel, EvidenceRef } from "./types";

const words = (s: string) => (s.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length > 2 && !["the", "and", "data", "team"].includes(w));

/** The document class a registered document most likely belongs to (by its title), if any. */
export function classifyDocument(doc: DocMeta, classes: ContextItem[]): ContextItem | null {
  const t = new Set(words(`${doc.title} ${doc.kind}`));
  let best: ContextItem | null = null, score = 0;
  for (const c of classes) {
    const w = words(c.name);
    const s = w.length ? w.filter((x) => t.has(x) || t.has(x.replace(/s$/, ""))).length / w.length : 0;
    if (s > score) (best = c), (score = s);
  }
  return score >= 0.5 ? best : null;
}

export function itemEvidence(model: ContextModel, fragments: Fragment[], cat: Catalog | null, docs: DocMeta[]): Record<string, EvidenceRef[]> {
  const out: Record<string, EvidenceRef[]> = {};
  const push = (id: string, e: EvidenceRef) => (out[id] ??= []).push(e);
  const docTitle = (id: string) => docs.find((d) => d.id === id)?.title ?? id;
  const classes = model.items.filter((i) => i.family === "document_class");

  for (const it of model.items) {
    const keys = new Set([it.id, ...(it.keys ?? [])]);
    for (const f of fragments) {
      if (!f.key || !keys.has(f.key) || f.status === "rejected") continue;
      push(it.id, {
        kind: "fragment", ref: f.id, label: `${docTitle(f.source_span?.doc ?? f.source_id)} · ${f.title}`,
        quote: f.original_text.slice(0, 600), directness: f.type === "learned_rule" ? "inferred" : "direct",
        supports: f.status !== "superseded", authority: `Trust ${f.trust_grade}`, owner: f.owner,
      });
    }
    if (cat && it.family === "field") {
      for (const col of (it.spec?.columns as string[] | undefined) ?? []) {
        for (const c of cat.columns.filter((x) => x.name === col)) push(it.id, { kind: "schema", ref: `${cat.schema}.${c.table}.${c.name}`, label: `${c.table}.${c.name} (${c.type})`, directness: "direct", supports: true, authority: "Connected database" });
      }
    }
    if (cat && it.family === "entity" && it.spec?.table && cat.tables.includes(String(it.spec.table))) {
      push(it.id, { kind: "schema", ref: `${cat.schema}.${it.spec.table}`, label: `Table ${it.spec.table}`, directness: "direct", supports: true, authority: "Connected database" });
    }
    for (const e of it.evidence?.sources ?? []) push(it.id, e);
  }
  for (const d of docs) {
    if (d.kind === "metrics_yaml") continue;
    const c = classifyDocument(d, classes);
    if (c) push(c.id, { kind: "document", ref: d.id, label: d.title, directness: "inferred", supports: true, owner: d.owner, authority: "Registered document (classified by title)" });
  }
  return out;
}
