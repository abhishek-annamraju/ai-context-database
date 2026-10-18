/** Compare versions, export the model as YAML or JSON, and check a file before importing it. */
import YAML from "yaml";
import { LINK_KINDS, type ContextItem, type ContextModel, type ModelLink } from "./types";

export interface ModelDiff {
  added: { id: string; name: string; family: string }[];
  removed: { id: string; name: string; family: string }[];
  changed: { id: string; name: string; fields: string[] }[];
  linksAdded: ModelLink[];
  linksRemoved: ModelLink[];
}
const IGNORE = new Set(["version", "origins"]);
const linkKey = (l: ModelLink) => `${l.src}|${l.kind}|${l.dst}`;
/** JSON with sorted keys and no undefined values, so storage order never shows up as a change. */
export const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().filter((k) => x[k] !== undefined).map((k) => [k, x[k]])) : x));

export function diffModels(a: ContextModel, b: ContextModel): ModelDiff {
  const A = new Map(a.items.map((i) => [i.id, i])), B = new Map(b.items.map((i) => [i.id, i]));
  const brief = (i: ContextItem) => ({ id: i.id, name: i.name, family: i.family });
  const changed: ModelDiff["changed"] = [];
  for (const [id, nb] of B) {
    const na = A.get(id);
    if (!na) continue;
    const keys = new Set([...Object.keys(na), ...Object.keys(nb)].filter((k) => !IGNORE.has(k)));
    const fields = [...keys].filter((k) => canon((na as unknown as Record<string, unknown>)[k]) !== canon((nb as unknown as Record<string, unknown>)[k]));
    if (fields.length) changed.push({ id, name: nb.name, fields });
  }
  const la = new Set(a.links.map(linkKey)), lb = new Set(b.links.map(linkKey));
  return {
    added: [...B.values()].filter((i) => !A.has(i.id)).map(brief),
    removed: [...A.values()].filter((i) => !B.has(i.id)).map(brief),
    changed,
    linksAdded: b.links.filter((l) => !la.has(linkKey(l))),
    linksRemoved: a.links.filter((l) => !lb.has(linkKey(l))),
  };
}
export const isEmptyDiff = (d: ModelDiff) => !d.added.length && !d.removed.length && !d.changed.length && !d.linksAdded.length && !d.linksRemoved.length;

export function exportModel(model: ContextModel, format: "yaml" | "json", meta: Record<string, unknown> = {}): string {
  const doc = { kind: "context-model", schema: 1, domain: model.domain, ...meta, items: model.items, links: model.links };
  return format === "json" ? JSON.stringify(doc, null, 2) + "\n" : `# Context database export. Review changes in Git like any other file.\n${YAML.stringify(doc, { lineWidth: 0, aliasDuplicateObjects: false })}`;
}

/** Parse and validate an import. Errors say exactly where the problem is. */
export function parseImport(text: string, domain: string): { model: ContextModel | null; errors: string[] } {
  const errors: string[] = [];
  let doc: unknown;
  try {
    doc = text.trim().startsWith("{") ? JSON.parse(text) : YAML.parse(text);
  } catch (e) {
    return { model: null, errors: [`Couldn't read the file: ${(e as Error).message.split("\n")[0]}`] };
  }
  const d = doc as { kind?: string; domain?: string; items?: unknown; links?: unknown };
  if (!d || typeof d !== "object") return { model: null, errors: ["The file is empty or isn't a context database."] };
  if (d.kind !== "context-model") errors.push('Missing "kind: context-model" at the top.');
  if (d.domain && d.domain !== domain) errors.push(`This model is for "${d.domain}", but your workspace is "${domain}".`);
  if (!Array.isArray(d.items)) return { model: null, errors: [...errors, 'Missing an "items" list.'] };
  const items: ContextItem[] = [];
  const seen = new Set<string>();
  d.items.forEach((raw, i) => {
    const it = raw as Partial<ContextItem>;
    const at = `items[${i}]${it?.id ? ` (${it.id})` : ""}`;
    if (!it || typeof it !== "object") return void errors.push(`${at}: not an object.`);
    if (!it.id || typeof it.id !== "string") return void errors.push(`${at}: needs an "id".`);
    if (seen.has(it.id)) return void errors.push(`${at}: duplicate id.`);
    if (!it.name || typeof it.name !== "string") errors.push(`${at}: needs a "name".`);
    if (!it.family || typeof it.family !== "string") errors.push(`${at}: needs a "family".`);
    if (it.status && !["draft", "active", "deprecated", "superseded"].includes(it.status)) errors.push(`${at}: status "${it.status}" isn't one of draft, active, deprecated, superseded.`);
    if (it.criticality && !["critical", "high", "medium", "low"].includes(it.criticality)) errors.push(`${at}: criticality "${it.criticality}" isn't valid.`);
    seen.add(it.id);
    items.push({ status: "draft", version: 1, criticality: "medium", required: false, ...it, origins: [...(it.origins ?? []), { kind: "import", note: "Imported from a file" }] } as ContextItem);
  });
  const links: ModelLink[] = [];
  (Array.isArray(d.links) ? d.links : []).forEach((raw, i) => {
    const l = raw as ModelLink;
    if (!l?.src || !l?.dst || !(LINK_KINDS as readonly string[]).includes(l.kind)) return void errors.push(`links[${i}]: needs src, dst and a known kind (${LINK_KINDS.join(", ")}).`);
    if (!seen.has(l.src) || !seen.has(l.dst)) return void errors.push(`links[${i}]: ${l.src} → ${l.dst} points at an item that isn't in the file.`);
    links.push({ ...l, status: l.status ?? "active" });
  });
  return { model: errors.length ? null : { domain, items, links }, errors };
}
