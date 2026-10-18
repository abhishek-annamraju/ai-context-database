/**
 * Every change to the context database is one of these actions, applied by one pure function.
 * People, Wis, imports and later steps all go through it, so edits are checked the same way
 * and each one can be described, proposed, previewed and audited.
 */
import { slug } from "./seed";
import { familyOf, LINK_KINDS, type Alternative, type ContextItem, type ContextModel, type ItemStatus, type ModelLinkKind, type Origin } from "./types";

export type ModelAction =
  | { type: "add_item"; item: Partial<ContextItem> & { family: string; name: string } }
  | { type: "update_item"; id: string; patch: Partial<ContextItem> }
  | { type: "set_status"; id: string; status: ItemStatus; reason?: string }
  | { type: "set_owner"; id: string; owner: string }
  | { type: "merge"; keep: string; drop: string }
  | { type: "split"; id: string; into: { name: string; definition?: string; scope?: string }[] }
  | { type: "add_alternative"; id: string; alternative: Omit<Alternative, "id" | "status"> & { id?: string; status?: Alternative["status"] } }
  | { type: "resolve"; id: string; choose: string; reason?: string }
  | { type: "link"; src: string; dst: string; kind: ModelLinkKind; note?: string }
  | { type: "unlink"; src: string; dst: string; kind: ModelLinkKind };

const PREFIX: Record<string, string> = { concept: "term", document_class: "doc", entity: "entity", field: "field", rule: "rule", metric: "metric", process: "process", role: "role" };
export const newId = (family: string, name: string) => `${PREFIX[family] ?? family}.${slug(name)}`;
const uniq = <T,>(xs: T[]) => [...new Set(xs)];
/** Merge a patch one level deep: each dimension object is merged, not replaced. */
function mergeItem(it: ContextItem, patch: Partial<ContextItem>): ContextItem {
  const out = { ...it } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (k === "id" || k === "family" || v === undefined) continue;
    const cur = out[k];
    out[k] = v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" && !Array.isArray(cur) ? { ...(cur as object), ...(v as object) } : v;
  }
  return out as unknown as ContextItem;
}

export interface ApplyResult { model: ContextModel; done: string[]; errors: string[]; touched: string[] }

export function applyModelActions(model: ContextModel, actions: ModelAction[], origin: Origin): ApplyResult {
  const m: ContextModel = structuredClone(model);
  const done: string[] = [], errors: string[] = [], touched = new Set<string>();
  const find = (id: string) => m.items.find((i) => i.id === id);
  const bump = (it: ContextItem) => {
    it.version += 1;
    if (!it.origins.some((o) => o.kind === origin.kind && o.note === origin.note)) it.origins.push(origin);
    touched.add(it.id);
  };
  const need = (id: string) => {
    const it = find(id);
    if (!it) errors.push(`No item "${id}".`);
    return it;
  };

  for (const a of actions) {
    switch (a.type) {
      case "add_item": {
        const id = a.item.id ?? newId(a.item.family, a.item.name);
        if (!a.item.name.trim()) { errors.push("A new item needs a name."); break; }
        if (find(id)) { errors.push(`"${id}" already exists.`); break; }
        const it: ContextItem = { status: "draft", version: 1, criticality: "medium", required: false, origins: [origin], ...a.item, id, name: a.item.name.trim() };
        m.items.push(it);
        touched.add(id);
        done.push(`Added ${familyOf(it.family).singular.toLowerCase()} "${it.name}"`);
        break;
      }
      case "update_item": {
        const it = need(a.id);
        if (!it) break;
        Object.assign(it, mergeItem(it, a.patch));
        bump(it);
        done.push(`Updated "${it.name}"`);
        break;
      }
      case "set_status": {
        const it = need(a.id);
        if (!it || it.status === a.status) break;
        it.status = a.status;
        if (a.reason) it.learning = { ...it.learning, feedback: [...(it.learning?.feedback ?? []), a.reason] };
        bump(it);
        done.push(`Marked "${it.name}" ${a.status}`);
        break;
      }
      case "set_owner": {
        const it = need(a.id);
        if (!it || !a.owner.trim()) break;
        it.owner = a.owner.trim();
        bump(it);
        done.push(`Owner of "${it.name}" is now ${it.owner}`);
        break;
      }
      case "merge": {
        const keep = need(a.keep), drop = need(a.drop);
        if (!keep || !drop || keep === drop) break;
        if (keep.family !== drop.family) { errors.push(`Can't merge a ${keep.family} into a ${drop.family}.`); break; }
        keep.meaning = { ...keep.meaning, synonyms: uniq([...(keep.meaning?.synonyms ?? []), drop.name, ...(drop.meaning?.synonyms ?? [])]) };
        keep.keys = uniq([...(keep.keys ?? []), drop.id, ...(drop.keys ?? [])]);
        keep.usage = { ...keep.usage, questions: uniq([...(keep.usage?.questions ?? []), ...(drop.usage?.questions ?? [])]), searchTerms: uniq([...(keep.usage?.searchTerms ?? []), ...(drop.usage?.searchTerms ?? [])]) };
        keep.required ||= drop.required;
        drop.status = "superseded";
        drop.time = { ...drop.time, supersededBy: keep.id };
        for (const l of m.links) {
          if (l.src === drop.id) l.src = keep.id;
          if (l.dst === drop.id) l.dst = keep.id;
        }
        m.links = m.links.filter((l, i, all) => l.src !== l.dst && all.findIndex((x) => x.src === l.src && x.dst === l.dst && x.kind === l.kind) === i);
        m.links.push({ src: keep.id, dst: drop.id, kind: "supersedes", status: "active" });
        bump(keep), bump(drop);
        done.push(`Merged "${drop.name}" into "${keep.name}"`);
        break;
      }
      case "split": {
        const it = need(a.id);
        if (!it || a.into.length < 2) { if (it) errors.push("Split into at least two items."); break; }
        for (const part of a.into) {
          const id = newId(it.family, part.name);
          if (find(id)) { errors.push(`"${id}" already exists.`); continue; }
          m.items.push({
            id, family: it.family, subtype: it.subtype, name: part.name, status: "draft", version: 1, criticality: it.criticality, required: it.required, owner: it.owner,
            origins: [origin, { kind: "inference", ref: it.id, note: `Split from "${it.name}"` }],
            meaning: { definition: part.definition, broader: [it.id] }, scope: part.scope ? { teams: [part.scope] } : undefined, usage: { questions: it.usage?.questions },
          });
          m.links.push({ src: it.id, dst: id, kind: "narrower", status: "active" });
          touched.add(id);
        }
        it.meaning = { ...it.meaning, narrower: uniq([...(it.meaning?.narrower ?? []), ...a.into.map((p) => newId(it.family, p.name))]) };
        bump(it);
        done.push(`Split "${it.name}" into ${a.into.map((p) => `"${p.name}"`).join(" and ")}`);
        break;
      }
      case "add_alternative": {
        const it = need(a.id);
        if (!it) break;
        const alts = it.ambiguity?.alternatives ?? [];
        const id = a.alternative.id ?? slug(a.alternative.label);
        if (alts.some((x) => x.id === id)) { errors.push(`"${it.name}" already has "${a.alternative.label}".`); break; }
        it.ambiguity = { resolution: "open", ...it.ambiguity, alternatives: [...alts, { status: "open", ...a.alternative, id }] };
        if (it.ambiguity.resolution === "not_ambiguous") it.ambiguity.resolution = "open";
        bump(it);
        done.push(`Added the meaning "${a.alternative.label}" to "${it.name}"`);
        break;
      }
      case "resolve": {
        const it = need(a.id);
        const alt = it?.ambiguity?.alternatives.find((x) => x.id === a.choose);
        if (!it || !it.ambiguity) break;
        if (!alt) { errors.push(`"${it.name}" has no meaning "${a.choose}".`); break; }
        for (const x of it.ambiguity.alternatives) {
          if (x.id === alt.id) x.status = "chosen";
          else if (x.relation === "competing" || x.relation === "equivalent") (x.status = "rejected"), (x.reason = a.reason ?? `"${alt.label}" was chosen.`);
          else x.status = "candidate";
        }
        it.ambiguity.resolution = it.ambiguity.alternatives.some((x) => x.relation === "scoped_variant") ? "scoped" : "resolved";
        it.ambiguity.resolvedWith = alt.id;
        if (alt.scope) it.ambiguity.defaultScope = alt.scope;
        it.meaning = { ...it.meaning, definition: alt.definition };
        it.learning = { ...it.learning, openQuestions: (it.learning?.openQuestions ?? []).filter((q) => q !== it.ambiguity?.question) };
        bump(it);
        done.push(`"${it.name}" now means "${alt.label}"`);
        break;
      }
      case "link":
      case "unlink": {
        if (!(LINK_KINDS as readonly string[]).includes(a.kind)) { errors.push(`Unknown relationship "${a.kind}".`); break; }
        const src = need(a.src), dst = need(a.dst);
        if (!src || !dst) break;
        const at = m.links.findIndex((l) => l.src === a.src && l.dst === a.dst && l.kind === a.kind);
        if (a.type === "link") {
          if (at >= 0) break;
          m.links.push({ src: a.src, dst: a.dst, kind: a.kind, status: "active", note: a.note });
          done.push(`"${src.name}" ${a.kind.replace(/_/g, " ")} "${dst.name}"`);
        } else {
          if (at < 0) break;
          m.links.splice(at, 1);
          done.push(`Removed "${src.name}" ${a.kind.replace(/_/g, " ")} "${dst.name}"`);
        }
        touched.add(a.src), touched.add(a.dst);
        break;
      }
    }
  }
  return { model: m, done, errors, touched: [...touched] };
}
