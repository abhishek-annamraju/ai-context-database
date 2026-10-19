/**
 * How later steps use the context database: which sources fill which parts of it (Step 3),
 * which model item each fragment files under and what extraction found that the model lacks
 * (Step 4), data that breaks its standards (Step 5), gaps between model and context
 * (Step 6), the model entries an answer used (Step 7), and corrections that become
 * proposals (Step 8). Additive: engines keep working without it.
 */
import { loadPack } from "../content";
import { q } from "../db";
import { loadCatalog, type Catalog } from "../engine/catalog";
import { loadFragments } from "../engine/store";
import type { Fragment } from "../engine/types";
import type { ModelAction } from "./apply";
import { classifyDocument } from "./evidence";
import { loadModel, propose } from "./service";
import type { ContextItem, ContextModel } from "./types";

const live = (m: ContextModel) => m.items.filter((i) => i.status !== "superseded" && i.status !== "deprecated");
const brief = (i: ContextItem) => ({ id: i.id, name: i.name, family: i.family });

/** The model item a fragment files under: by key, or a key the item lists. */
export function filingFor(m: ContextModel | null, fragments: Fragment[]): Record<string, { id: string; name: string } | null> {
  const byKey = new Map<string, ContextItem>();
  // Aliases first, then ids: an item's own id always wins over another item listing it as a key.
  for (const it of m ? live(m) : []) for (const k of it.keys ?? []) if (!byKey.has(k)) byKey.set(k, it);
  for (const it of m ? live(m) : []) byKey.set(it.id, it);
  return Object.fromEntries(fragments.map((f) => {
    const it = f.key ? byKey.get(f.key) : undefined;
    return [f.id, it ? { id: it.id, name: it.name } : null];
  }));
}

// ------------------------------------------------------------------ Step 3
export async function modelCoverage(uid: string) {
  const m = await loadModel(uid);
  if (!m) return null;
  const pack = loadPack(m.domain);
  const cat = await loadCatalog(m.domain).catch(() => null);
  const items = live(m);
  const systemsOfTable = (t: string) => (pack.systems ?? []).filter((s) => s.items.some((x) => x.table === t)).map((s) => s.name);
  const systemsOfDoc = (d: string) => (pack.systems ?? []).filter((s) => s.items.some((x) => x.doc === d)).map((s) => s.name);
  const rows = items.filter((i) => ["document_class", "entity", "field"].includes(i.family)).map((it) => {
    let systems: string[] = [];
    if (it.family === "document_class") systems = pack.documents.filter((d) => classifyDocument(d, items.filter((x) => x.family === "document_class"))?.id === it.id).flatMap((d) => systemsOfDoc(d.id));
    if (it.family === "entity" && it.spec?.table && cat?.tables.includes(String(it.spec.table))) systems = systemsOfTable(String(it.spec.table));
    if (it.family === "field" && cat) systems = cat.columns.filter((c) => ((it.spec?.columns as string[] | undefined) ?? []).includes(c.name)).flatMap((c) => systemsOfTable(c.table));
    return { ...brief(it), required: it.required, systems: [...new Set(systems)] };
  });
  return { rows, filled: rows.filter((r) => r.systems.length).length, total: rows.length };
}

// ------------------------------------------------------------------ Step 5
export interface ModelCheck { check: "id_pattern" | "unit" | "unmapped"; severity: "high" | "medium" | "low"; table: string; column: string; count: number; detail: string; item?: { id: string; name: string } }
export async function modelChecks(uid: string): Promise<ModelCheck[]> {
  const m = await loadModel(uid);
  if (!m) return [];
  const cat = await loadCatalog(m.domain).catch(() => null);
  if (!cat) return [];
  return runModelChecks(m, cat);
}
export async function runModelChecks(m: ContextModel, cat: Catalog): Promise<ModelCheck[]> {
  const items = live(m);
  const out: ModelCheck[] = [];
  // Entity IDs that don't match the model's pattern, wherever the ID column appears.
  for (const e of items.filter((i) => i.family === "entity" && typeof i.spec?.id_pattern === "string" && i.spec?.table)) {
    const idCol = cat.byTable[String(e.spec!.table)]?.find((c) => c.name.endsWith("_id"))?.name;
    if (!idCol) continue;
    for (const c of cat.columns.filter((x) => x.name === idCol)) {
      const [{ n }] = await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${cat.schema}."${c.table}" WHERE "${c.name}" IS NOT NULL AND "${c.name}" !~ $1`, [`^(?:${e.spec!.id_pattern})$`]);
      if (n) out.push({ check: "id_pattern", severity: "high", table: c.table, column: c.name, count: n, detail: `${n} values don't match the ${e.name} ID pattern ${e.spec!.id_pattern}.`, item: { id: e.id, name: e.name } });
    }
  }
  // Columns stored in a non-standard unit the model knows how to convert.
  for (const f of items.filter((i) => i.family === "field")) {
    for (const alt of (f.spec?.alternatives as string[] | undefined) ?? []) {
      const name = alt.split(" ")[0];
      if (!/\(/.test(alt)) continue;
      for (const c of cat.columns.filter((x) => x.name === name)) out.push({ check: "unit", severity: "medium", table: c.table, column: c.name, count: 1, detail: `Stored as ${alt}; the standard is ${f.name}${f.spec?.unit ? ` in ${f.spec.unit}` : ""}.`, item: { id: f.id, name: f.name } });
    }
  }
  // Columns the model has no standard field for.
  const mapped = new Set(items.filter((i) => i.family === "field").flatMap((i) => (i.spec?.columns as string[] | undefined) ?? []));
  for (const t of cat.tables) {
    const cols = cat.byTable[t].filter((c) => !mapped.has(c.name) && !c.name.endsWith("_id"));
    if (cols.length) out.push({ check: "unmapped", severity: "low", table: t, column: cols.map((c) => c.name).join(", "), count: cols.length, detail: `${cols.length} ${cols.length === 1 ? "column has" : "columns have"} no standard field in the model.` });
  }
  return out;
}

// ------------------------------------------------------------------ Step 4
/** After extraction: context the model doesn't have yet becomes one proposal to review. */
export async function proposeFromExtraction(uid: string) {
  const m = await loadModel(uid);
  if (!m) return null;
  const fragments = (await loadFragments(uid)).filter((f) => f.key && f.status !== "rejected" && f.source_id !== "intent_profile");
  const filing = filingFor(m, fragments);
  const pending = await q<{ actions: ModelAction[] }>("SELECT actions FROM ctx.model_proposals WHERE workspace_id = $1 AND status = 'pending' AND source = 'extraction'", [uid]);
  const already = new Set(pending.flatMap((p) => p.actions.map((a) => (a.type === "add_item" ? a.item.id : ""))));
  const seen = new Set<string>();
  const actions: ModelAction[] = [];
  for (const f of fragments) {
    if (filing[f.id] || seen.has(f.key!) || already.has(f.key!)) continue;
    seen.add(f.key!);
    const family = f.key!.startsWith("metric.") ? "metric" : /^(rule|exception|mapping|fact)\./.test(f.key!) ? "rule" : "concept";
    const subtype = f.key!.split(".")[0] === "exception" ? "exception" : f.key!.split(".")[0] === "mapping" ? "mapping" : undefined;
    actions.push({ type: "add_item", item: { id: f.key!, family, subtype, name: f.title.replace(/^Team: /, ""), description: f.lean_text, ...(family === "rule" ? { spec: { statement: f.lean_text } } : {}), ...(family === "concept" ? { meaning: { definition: f.lean_text } } : {}), owner: f.owner, origins: [{ kind: "extraction", ref: f.id, note: `Found in ${f.source_id}` }] } });
  }
  return actions.length ? propose(uid, "extraction", `Extraction found ${actions.length} ${actions.length === 1 ? "thing" : "things"} the model doesn't have`, "Each was stated in a document but has no place in the model yet. Accept the ones that belong.", actions) : null;
}

// ------------------------------------------------------------------ Step 6
export async function modelGaps(uid: string) {
  const m = await loadModel(uid);
  if (!m) return null;
  const fragments = (await loadFragments(uid)).filter((f) => f.status === "active" && f.key);
  const filing = filingFor(m, fragments);
  const unfiled = fragments.filter((f) => !filing[f.id]).map((f) => ({ id: f.id, title: f.title, key: f.key }));
  const filedItems = new Set(Object.values(filing).filter(Boolean).map((x) => x!.id));
  const extracted = fragments.some((f) => f.source_id !== "intent_profile");
  const empty = extracted ? live(m).filter((i) => i.required && ["concept", "rule", "metric"].includes(i.family) && !filedItems.has(i.id)).map(brief) : [];
  return { unfiled, empty, extracted };
}

// ------------------------------------------------------------------ Step 7
export async function modelUsed(uid: string, usedFragmentIds: string[]) {
  const m = await loadModel(uid);
  if (!m || !usedFragmentIds.length) return [];
  const fragments = (await loadFragments(uid, true)).filter((f) => usedFragmentIds.includes(f.id));
  const filing = filingFor(m, fragments);
  const out = new Map<string, { id: string; name: string }>();
  for (const v of Object.values(filing)) if (v) out.set(v.id, v);
  return [...out.values()];
}

// ------------------------------------------------------------------ Step 8
/** An approved correction becomes a proposal on the model item it touches (or a new rule). */
export async function proposeFromFeedback(uid: string, f: Fragment) {
  const m = await loadModel(uid);
  if (!m || !f.key) return null;
  const it = filingFor(m, [f])[f.id];
  const actions: ModelAction[] = it
    ? [{ type: "update_item", id: it.id, patch: { learning: { ...(m.items.find((i) => i.id === it.id)?.learning ?? {}), feedback: [...(m.items.find((i) => i.id === it.id)?.learning?.feedback ?? []), f.lean_text] } } }]
    : [{ type: "add_item", item: { id: f.key, family: "rule", subtype: "learned", name: f.title, spec: { statement: f.lean_text }, origins: [{ kind: "feedback", ref: f.id, note: "Approved correction in Step 7" }] } }];
  return propose(uid, "feedback", it ? `A correction about "${it.name}"` : `A learned rule: ${f.title}`, "Approved from feedback in Step 7.", actions);
}
