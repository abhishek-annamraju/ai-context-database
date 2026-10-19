/**
 * Server side of Step 2: load, seed, edit, propose, approve, version, import and export a
 * workspace's context database. Every write goes through applyModelActions and leaves an audit
 * entry; approved versions are snapshots and are never overwritten.
 */
import { HttpError } from "../auth/session";
import { loadModelTemplate, loadPack } from "../content";
import { one, pool, q } from "../db";
import { mod } from "../domains";
import { loadCatalog } from "../engine/catalog";
import type { IntentProfile } from "../engine/intent";
import { DIMS } from "../engine/embed";
import { getMeta, loadFragments, loadLinks } from "../engine/store";
import { FRONT_OF_MIND_BUDGET, HALF_LIFE_DAYS } from "../engine/tiers";
import { applyModelActions, type ModelAction } from "./apply";
import { withDefaults } from "./defaults";
import { itemEvidence } from "./evidence";
import { canon, diffModels, exportModel, isEmptyDiff, parseImport, type ModelDiff } from "./io";
import { readiness, type Readiness } from "./readiness";
import { byFamilyThenName, draftModel } from "./seed";
import { CARDS, FAMILIES, familyOf, type ContextItem, type ContextModel, type ModelLink, type Origin } from "./types";

type Source = "template" | "human" | "wis" | "import" | "restore" | "approval" | "extraction" | "feedback" | "profile" | "review";
export interface Proposal { id: number; source: string; title: string; rationale: string | null; actions: ModelAction[]; status: string; created_at: string; decided_by: string | null; preview: string[]; errors: string[] }
export interface VersionRow { version: number; kind: "draft" | "approved"; label: string | null; actor: string | null; at: string; summary: Record<string, unknown> }

const profileOf = async (uid: string) => (await one<{ profile: IntentProfile }>("SELECT profile FROM intent_profiles WHERE user_id = $1", [uid]))?.profile ?? null;
async function domainOf(uid: string): Promise<string> {
  const { hasModule, DEFAULT_DOMAIN } = await import("../domains");
  const d = (await profileOf(uid))?.domain;
  return hasModule(d) ? d : DEFAULT_DOMAIN;
}

// ------------------------------------------------------------------ storage
export async function loadModel(uid: string): Promise<ContextModel | null> {
  const meta = await one<{ domain: string }>("SELECT domain FROM ctx.model_meta WHERE workspace_id = $1", [uid]);
  if (!meta) return null;
  const items = await q<{ data: ContextItem }>("SELECT data FROM ctx.model_items WHERE workspace_id = $1", [uid]);
  const links = await q<{ src: string; dst: string; kind: string; data: Partial<ModelLink> }>("SELECT src, dst, kind, data FROM ctx.model_links WHERE workspace_id = $1", [uid]);
  return { domain: meta.domain, items: items.map((r) => r.data).sort(byFamilyThenName), links: links.map((l) => ({ status: "active", ...l.data, src: l.src, dst: l.dst, kind: l.kind as ModelLink["kind"] })) };
}

/** Write a new state of the model: only what changed, with an audit entry per changed item. */
async function commit(uid: string, prev: ContextModel | null, next: ContextModel, meta: { source: Source; actor: string; reason: string }) {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    await c.query("INSERT INTO ctx.model_meta (workspace_id, domain) VALUES ($1, $2) ON CONFLICT (workspace_id) DO UPDATE SET domain = EXCLUDED.domain", [uid, next.domain]);
    const before = new Map((prev?.items ?? []).map((i) => [i.id, i]));
    const after = new Map(next.items.map((i) => [i.id, i]));
    const changed = [...after].filter(([id, it]) => { const old = before.get(id); return !old || canon(old) !== canon(it); });
    // Batched: a fresh model has well over a thousand items.
    for (let i = 0; i < changed.length; i += 200) {
      const chunk = changed.slice(i, i + 200);
      await c.query(
        `INSERT INTO ctx.model_items (workspace_id, id, family, status, data, updated_at, updated_by)
         SELECT $1, x.id, x.family, x.status, x.data, now(), $2 FROM jsonb_to_recordset($3::jsonb) AS x(id text, family text, status text, data jsonb)
         ON CONFLICT (workspace_id, id) DO UPDATE SET family = EXCLUDED.family, status = EXCLUDED.status, data = EXCLUDED.data, updated_at = now(), updated_by = EXCLUDED.updated_by`,
        [uid, meta.actor, JSON.stringify(chunk.map(([id, it]) => ({ id, family: it.family, status: it.status, data: it })))],
      );
      if (meta.source !== "template") {
        await c.query(
          `INSERT INTO ctx.model_changes (workspace_id, item_id, source, actor, reason, before, after)
           SELECT $1, x.item_id, $2, $3, $4, x.before, x.after FROM jsonb_to_recordset($5::jsonb) AS x(item_id text, before jsonb, after jsonb)`,
          [uid, meta.source, meta.actor, meta.reason, JSON.stringify(chunk.map(([id, it]) => ({ item_id: id, before: before.get(id) ?? null, after: it })))],
        );
      }
    }
    for (const [id, old] of before) {
      if (after.has(id)) continue;
      await c.query("DELETE FROM ctx.model_items WHERE workspace_id = $1 AND id = $2", [uid, id]);
      await c.query("INSERT INTO ctx.model_changes (workspace_id, item_id, source, actor, reason, before, after) VALUES ($1,$2,$3,$4,$5,$6,NULL)", [uid, id, meta.source, meta.actor, meta.reason, JSON.stringify(old)]);
    }
    const key = (l: ModelLink) => `${l.src}|${l.dst}|${l.kind}`;
    if (JSON.stringify((prev?.links ?? []).map(key).sort()) !== JSON.stringify(next.links.map(key).sort()) || !prev) {
      await c.query("DELETE FROM ctx.model_links WHERE workspace_id = $1", [uid]);
      for (let i = 0; i < next.links.length; i += 500) {
        const rows = next.links.slice(i, i + 500).map(({ src, dst, kind, ...data }) => ({ src, dst, kind, data }));
        await c.query("INSERT INTO ctx.model_links (workspace_id, src, dst, kind, data) SELECT $1, x.src, x.dst, x.kind, x.data FROM jsonb_to_recordset($2::jsonb) AS x(src text, dst text, kind text, data jsonb) ON CONFLICT DO NOTHING", [uid, JSON.stringify(rows)]);
      }
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

export async function clearModel(uid: string) {
  for (const t of ["model_items", "model_links", "model_changes", "model_proposals", "model_versions", "model_meta"]) await q(`DELETE FROM ctx.${t} WHERE workspace_id = $1`, [uid]);
}

async function freshDraft(uid: string, domain: string): Promise<ContextModel> {
  return draftModel({ pack: loadPack(domain), template: loadModelTemplate(domain), profile: await profileOf(uid), scopePersona: mod(domain).scopePersona });
}

/** The workspace's model, seeded from the template and Step 1 on first use (or after a domain switch). */
export async function ensureModel(uid: string): Promise<ContextModel> {
  const domain = await domainOf(uid);
  const cur = await loadModel(uid);
  if (cur && cur.domain === domain) return cur;
  if (cur) await clearModel(uid);
  const draft = await freshDraft(uid, domain);
  await commit(uid, null, draft, { source: "template", actor: "Wis", reason: "Starting model from the industry template and your Step 1 answers" });
  return draft;
}

/**
 * Step 1 changed after the model exists. If nobody has edited the model, re-draft it quietly;
 * otherwise turn the differences into a proposal, so no edit is overwritten.
 */
export async function syncWithProfile(uid: string) {
  const cur = await loadModel(uid);
  if (!cur) return;
  const domain = await domainOf(uid);
  if (cur.domain !== domain) return void (await clearModel(uid));
  const edited = await one<{ n: number }>("SELECT COUNT(*)::int n FROM ctx.model_changes WHERE workspace_id = $1", [uid]);
  const draft = await freshDraft(uid, domain);
  if (!edited?.n) return void (await commit(uid, cur, draft, { source: "template", actor: "Wis", reason: "Re-drafted after Step 1 changed" }));
  const actions = updatesFrom(cur, draft);
  if (actions.length) await propose(uid, "profile", "Your Step 1 answers changed", "These items follow from the new focus areas, questions or meanings.", actions);
}

/** Changes that bring a model in line with a fresh draft, without touching human edits. */
function updatesFrom(cur: ContextModel, draft: ContextModel): ModelAction[] {
  const have = new Map(cur.items.map((i) => [i.id, i]));
  const out: ModelAction[] = [];
  for (const d of draft.items) {
    const c = have.get(d.id);
    if (!c) out.push({ type: "add_item", item: d });
    else if (!c.origins.some((o) => o.kind === "human" || o.kind === "wis" || o.kind === "import")) {
      const patch: Partial<ContextItem> = {};
      for (const k of ["required", "criticality", "usage", "ambiguity", "meaning", "importance", "spec", "description"] as const) {
        if (JSON.stringify(c[k]) !== JSON.stringify(d[k])) (patch as Record<string, unknown>)[k] = d[k];
      }
      if (Object.keys(patch).length) out.push({ type: "update_item", id: d.id, patch: { ...patch, origins: d.origins } });
    }
  }
  return out;
}

// ------------------------------------------------------------------ the view
export interface ModelView {
  domain: string;
  company: string;
  model: ContextModel;
  evidence: Record<string, import("./types").EvidenceRef[]>;
  readiness: Readiness;
  cards: { family: string; label: string; blurb: string; icon: string; tint: number; count: number; examples: string[]; attention: number }[];
  more: { family: string; label: string; count: number }[];
  origins: { kind: string; label: string; count: number }[];
  stores: { id: string; label: string; holds: string; count: number; physical: string }[];
  proposals: Proposal[];
  versions: VersionRow[];
  approved: number | null;
  changedSinceApproved: ModelDiff | null;
  questions: string[];
  extracted: boolean;
  launched: { at: string; by: string | null } | null;
  /** Topic id -> label (the domain's focus areas). */
  topics: Record<string, string>;
  /** Where the context lives (three stores) and how it is remembered (two strengths), with live counts. */
  storage: {
    vectors: number; dims: number; passages: number; tables: number; columns: number; rows: number;
    tiers: Record<"front_of_mind" | "on_probation" | "dormant" | "archived", number>;
    halfLifeDays: number; frontBudget: number;
  };
}

export async function modelView(uid: string): Promise<ModelView> {
  const model = await ensureModel(uid);
  const domain = model.domain;
  const pack = loadPack(domain);
  const [profile, fragments, links, meta, cat, proposals, versions, launchedRow] = await Promise.all([
    profileOf(uid), loadFragments(uid, true), loadLinks(uid), getMeta(uid), loadCatalog(domain).catch(() => null),
    listProposals(uid), listVersions(uid), one<{ launched_at: string | null; launched_by: string | null }>("SELECT launched_at, launched_by FROM ctx.model_meta WHERE workspace_id = $1", [uid]),
  ]);
  const [stored, rowCount] = await Promise.all([
    // Extracted context only: the Step 1 profile is also stored as a fragment, but it isn't a source passage.
    one<{ vectors: number; passages: number }>(`SELECT
      (SELECT COUNT(*)::int FROM ctx.fragment_vectors v JOIN ctx.fragments f ON f.id = v.fragment_id WHERE v.workspace_id = $1 AND f.source_id <> 'intent_profile') vectors,
      (SELECT COUNT(*)::int FROM ctx.fragment_text t JOIN ctx.fragments f ON f.id = t.fragment_id WHERE t.workspace_id = $1 AND f.source_id <> 'intent_profile') passages`, [uid]),
    cat?.tables.length ? one<{ n: number }>(`SELECT (${cat.tables.map((t) => `(SELECT COUNT(*) FROM ${cat.schema}."${t}")`).join(" + ")})::int n`).then((r) => r?.n ?? 0, () => 0) : Promise.resolve(0),
  ]);
  const evidence = itemEvidence(model, fragments, cat, pack.documents);
  const questions = profile?.confirmed_questions.map((x) => x.text) ?? [];
  const extracted = meta.loaded_docs.length > 0;
  const ready = readiness(model, { questions, evidence, extracted });
  const live = model.items.filter((i) => i.status !== "superseded");
  const famOf = new Map(live.map((i) => [i.id, i.family]));
  const attention = (fam: string) => new Set(ready.findings.filter((f) => f.severity !== "info" && f.itemId && famOf.get(f.itemId) === fam).map((f) => f.itemId)).size;
  const examplesOf = (fam: string) => live.filter((i) => i.family === fam).sort((a, b) => Number(b.required) - Number(a.required) || ["critical", "high", "medium", "low"].indexOf(a.criticality) - ["critical", "high", "medium", "low"].indexOf(b.criticality)).slice(0, 3).map((i) => i.label ?? i.name);
  const lastApproved = versions.find((v) => v.kind === "approved") ?? null;
  const approvedModel = lastApproved ? await versionModel(uid, lastApproved.version) : null;
  const originLabels: Record<string, string> = { template: "Industry template", focus_area: "Your focus areas", question: "Your questions", pinned: "Pinned meanings", role: "Your roles", human: "Your edits", wis: "Wis", import: "Imports", extraction: "Extraction", feedback: "Feedback" };
  const originCounts = Object.entries(originLabels).map(([kind, label]) => ({ kind, label, count: live.filter((i) => i.origins.some((o) => o.kind === kind)).length })).filter((o) => o.count || ["template", "focus_area", "question", "pinned", "role"].includes(o.kind));
  return {
    domain, company: mod(domain).company, model, evidence, readiness: ready,
    cards: CARDS.map((f) => ({ family: f, label: FAMILIES[f].label, blurb: FAMILIES[f].blurb, icon: FAMILIES[f].icon, tint: FAMILIES[f].tint, count: live.filter((i) => i.family === f).length, examples: examplesOf(f), attention: attention(f) })),
    more: [...new Set(live.map((i) => i.family))].filter((f) => familyOf(f).card === "more").map((f) => ({ family: f, label: familyOf(f).label, count: live.filter((i) => i.family === f).length })),
    origins: originCounts,
    stores: [
      { id: "glossary", label: "Term glossary", holds: "Concepts, definitions, synonyms, alternative meanings", count: live.filter((i) => i.family === "concept").length, physical: "ctx.model_items (family = concept)" },
      { id: "register", label: "Document register", holds: "Document classes and their sections", count: live.filter((i) => i.family === "document_class").length, physical: "ctx.model_items (family = document_class)" },
      { id: "datamap", label: "Data map", holds: "Entities, standard fields and the columns they map to", count: live.filter((i) => i.family === "entity" || i.family === "field").length, physical: "ctx.model_items (entity, field) + connected schema" },
      { id: "rules", label: "Rules, policies & exceptions", holds: "Conventions, rules, policies, exceptions, metric definitions", count: live.filter((i) => i.family === "rule" || i.family === "metric").length, physical: "ctx.model_items (rule, metric)" },
      { id: "fragments", label: "Typed fragment store", holds: "Extracted pieces of context, each filed under a model item", count: fragments.filter((f) => f.status !== "rejected").length, physical: "ctx.fragments, ctx.fragment_versions" },
      { id: "links", label: "Relationships", holds: "Model relationships and fragment links", count: model.links.length + links.length, physical: "ctx.model_links, ctx.links" },
      { id: "tiers", label: "Memory tiers", holds: "How often each fragment is used: front of mind to cold", count: fragments.filter((f) => f.tier === "front_of_mind").length, physical: "ctx.fragments.tier (Step 7)" },
    ],
    proposals, versions,
    approved: lastApproved?.version ?? null,
    changedSinceApproved: approvedModel ? diffModels(approvedModel, model) : null,
    questions, extracted,
    launched: launchedRow?.launched_at ? { at: launchedRow.launched_at, by: launchedRow.launched_by } : null,
    topics: Object.fromEntries((pack.subdomains ?? []).map((s) => [s.id, s.label])),
    storage: {
      vectors: stored?.vectors ?? 0, dims: DIMS, passages: stored?.passages ?? 0,
      tables: cat?.tables.length ?? 0, columns: cat?.columns.length ?? 0, rows: rowCount ?? 0,
      tiers: { front_of_mind: 0, on_probation: 0, dormant: 0, archived: 0, ...Object.fromEntries(Object.entries(fragments.filter((f) => f.status === "active").reduce<Record<string, number>>((a, f) => ((a[f.tier] = (a[f.tier] ?? 0) + 1), a), {}))) },
      halfLifeDays: HALF_LIFE_DAYS, frontBudget: FRONT_OF_MIND_BUDGET,
    },
  };
}

/** Step 5: the parts of Step 2's readiness that the context database's readiness score uses. */
export async function modelReadiness(uid: string) {
  const model = await ensureModel(uid);
  const pack = loadPack(model.domain);
  const [profile, fragments, meta, cat, versions] = await Promise.all([profileOf(uid), loadFragments(uid, true), getMeta(uid), loadCatalog(model.domain).catch(() => null), listVersions(uid)]);
  const evidence = itemEvidence(model, fragments, cat, pack.documents);
  const ready = readiness(model, { questions: profile?.confirmed_questions.map((x) => x.text) ?? [], evidence, extracted: meta.loaded_docs.length > 0 });
  return { covered: ready.covered, total: ready.total, blockers: ready.counts.blocker, approved: versions.some((v) => v.kind === "approved") };
}

// ------------------------------------------------------------------ edits and proposals
export async function editModel(uid: string, actions: ModelAction[], actor: string, reason: string, source: Source = "human") {
  const cur = await ensureModel(uid);
  const origin: Origin = { kind: source === "wis" ? "wis" : source === "import" ? "import" : source === "extraction" ? "extraction" : source === "feedback" ? "feedback" : "human", ref: actor, note: reason };
  const r = applyModelActions(cur, actions, origin);
  if (r.errors.length && !r.done.length) throw new HttpError(400, r.errors.join(" "));
  // An approved item that changes goes back to draft: the approved snapshot keeps the old one.
  if (source !== "approval" && source !== "review") for (const it of r.model.items) if (r.touched.includes(it.id) && it.status === "active" && actions.some((a) => a.type !== "set_status")) it.status = "draft";
  // New items start as complete as the template's: every dimension gets its default.
  const had = new Set(cur.items.map((i) => i.id));
  const pack = loadPack(cur.domain);
  const personaName = (id?: string) => (id ? pack.personas.find((p) => p.id === id)?.name ?? id : undefined);
  for (const it of r.model.items) if (!had.has(it.id)) withDefaults(it, r.model, { pack, now: new Date().toISOString().slice(0, 10), personaName, industry: false });
  await commit(uid, cur, r.model, { source, actor, reason });
  return { done: r.done, errors: r.errors };
}

/**
 * The review deck: a person keeps industry defaults (confirmed, active, verified by them),
 * sets them aside (deprecated), or undoes either. Each choice is an audited edit.
 */
export async function reviewItems(uid: string, decisions: { id: string; choice: "keep" | "drop" | "undo" }[], actor: string) {
  const cur = await ensureModel(uid);
  const at = new Date().toISOString().slice(0, 10);
  const actions: ModelAction[] = [];
  for (const { id, choice } of decisions) {
    const it = cur.items.find((i) => i.id === id);
    if (!it) continue;
    if (choice === "keep") actions.push({ type: "update_item", id, patch: { status: "active", evidence: { ...it.evidence, verified: { by: actor, at } }, time: { ...it.time, lastVerified: at } } });
    else if (choice === "drop") actions.push({ type: "set_status", id, status: "deprecated", reason: "Not used here (review deck)" });
    // Dimensions merge key by key, so an explicit undefined clears the confirmation.
    else actions.push({ type: "update_item", id, patch: { status: "draft", evidence: { verified: undefined }, time: { lastVerified: undefined } } });
  }
  if (!actions.length) throw new HttpError(400, "Nothing to review.");
  return editModel(uid, actions, actor, "Reviewed in the review deck", "review");
}

export async function propose(uid: string, source: string, title: string, rationale: string, actions: ModelAction[]) {
  if (!actions.length) return null;
  const row = await one<{ id: number }>("INSERT INTO ctx.model_proposals (workspace_id, source, title, rationale, actions) VALUES ($1,$2,$3,$4,$5) RETURNING id", [uid, source, title, rationale, JSON.stringify(actions)]);
  return row!.id;
}

export async function listProposals(uid: string, all = false): Promise<Proposal[]> {
  const rows = await q<Omit<Proposal, "preview" | "errors">>(`SELECT id::int, source, title, rationale, actions, status, created_at, decided_by FROM ctx.model_proposals WHERE workspace_id = $1 ${all ? "" : "AND status = 'pending'"} ORDER BY created_at DESC LIMIT 100`, [uid]);
  const cur = await loadModel(uid);
  return rows.map((p) => {
    const r = cur ? applyModelActions(cur, p.actions, { kind: "wis", note: "preview" }) : { done: [], errors: [] };
    return { ...p, preview: r.done, errors: r.errors };
  });
}

export async function decideProposal(uid: string, id: number, accept: boolean, actor: string) {
  const p = await one<{ source: string; title: string; actions: ModelAction[]; status: string }>("SELECT source, title, actions, status FROM ctx.model_proposals WHERE id = $1 AND workspace_id = $2", [id, uid]);
  if (!p) throw new HttpError(404, "unknown proposal");
  if (p.status !== "pending") throw new HttpError(409, "This proposal was already decided.");
  let done: string[] = [];
  if (accept) {
    const src = (["wis", "import", "extraction", "feedback"].includes(p.source) ? p.source : "human") as Source;
    done = (await editModel(uid, p.actions, actor, `Accepted proposal: ${p.title}`, src)).done;
  }
  await q("UPDATE ctx.model_proposals SET status = $3, decided_by = $4, decided_at = now() WHERE id = $1 AND workspace_id = $2", [id, uid, accept ? "accepted" : "rejected", actor]);
  return { done };
}

export async function itemHistory(uid: string, itemId: string) {
  return q<{ source: string; actor: string | null; reason: string | null; at: string; before: ContextItem | null; after: ContextItem | null }>(
    "SELECT source, actor, reason, at, before, after FROM ctx.model_changes WHERE workspace_id = $1 AND item_id = $2 ORDER BY at DESC, id DESC LIMIT 50", [uid, itemId],
  );
}

// ------------------------------------------------------------------ versions and approval
export async function listVersions(uid: string): Promise<VersionRow[]> {
  return q<VersionRow>("SELECT version, kind, label, actor, at, summary FROM ctx.model_versions WHERE workspace_id = $1 ORDER BY version DESC", [uid]);
}
async function versionModel(uid: string, version: number): Promise<ContextModel | null> {
  return (await one<{ snapshot: ContextModel }>("SELECT snapshot FROM ctx.model_versions WHERE workspace_id = $1 AND version = $2", [uid, version]))?.snapshot ?? null;
}
async function snapshot(uid: string, kind: "draft" | "approved", label: string, actor: string, summary: Record<string, unknown>) {
  const model = await ensureModel(uid);
  const n = (await one<{ v: number }>("SELECT COALESCE(MAX(version), 0)::int v FROM ctx.model_versions WHERE workspace_id = $1", [uid]))!.v + 1;
  await q("INSERT INTO ctx.model_versions (workspace_id, version, kind, label, snapshot, summary, actor) VALUES ($1,$2,$3,$4,$5,$6,$7)", [uid, n, kind, label, JSON.stringify(model), JSON.stringify(summary), actor]);
  return n;
}
export async function saveDraft(uid: string, actor: string, label?: string) {
  const model = await ensureModel(uid);
  return { version: await snapshot(uid, "draft", label?.trim() || "Draft", actor, { items: model.items.length }) };
}

/** Approve: blockers must be fixed, every warning acknowledged; drafts become active; a snapshot is kept. */
export async function approveModel(uid: string, actor: string, acknowledged: string[], note?: string) {
  const view = await modelView(uid);
  const blockers = view.readiness.findings.filter((f) => f.severity === "blocker");
  if (blockers.length) throw new HttpError(409, `Fix ${blockers.length} blocking ${blockers.length === 1 ? "issue" : "issues"} first: ${blockers.map((b) => b.title).join("; ")}`);
  const warnings = view.readiness.findings.filter((f) => f.severity === "warning");
  const missing = warnings.filter((w) => !acknowledged.includes(w.id));
  if (missing.length) throw new HttpError(409, `Acknowledge ${missing.length} ${missing.length === 1 ? "warning" : "warnings"} before approving.`);
  const drafts = view.model.items.filter((i) => i.status === "draft").map((i) => ({ type: "set_status", id: i.id, status: "active" }) as ModelAction);
  if (drafts.length) await editModel(uid, drafts, actor, "Approved the context database", "approval");
  const lastApproved = view.versions.find((v) => v.kind === "approved");
  const prev = lastApproved ? await versionModel(uid, lastApproved.version) : null;
  const now = await ensureModel(uid);
  const diff = prev ? diffModels(prev, now) : null;
  const version = await snapshot(uid, "approved", `Approved v${(view.versions.filter((v) => v.kind === "approved").length ?? 0) + 1}`, actor, {
    items: now.items.length, links: now.links.length, questions: `${view.readiness.covered} of ${view.readiness.total}`,
    acknowledged: warnings.map((w) => ({ id: w.id, title: w.title })), note: note ?? null,
    changes: diff ? { added: diff.added.length, removed: diff.removed.length, changed: diff.changed.length } : null,
  });
  return { version };
}

export async function diffVersions(uid: string, a: number | "current", b: number | "current") {
  const get = async (v: number | "current") => (v === "current" ? ensureModel(uid) : versionModel(uid, v));
  const [ma, mb] = await Promise.all([get(a), get(b)]);
  if (!ma || !mb) throw new HttpError(404, "unknown version");
  return diffModels(ma, mb);
}

/** Restore a version as the current draft. Approved snapshots stay as they are. */
export async function restoreVersion(uid: string, version: number, actor: string) {
  const snap = await versionModel(uid, version);
  if (!snap) throw new HttpError(404, "unknown version");
  const cur = await ensureModel(uid);
  const restored: ContextModel = { ...snap, items: snap.items.map((i) => ({ ...i, status: i.status === "active" ? "draft" : i.status })) };
  await commit(uid, cur, restored, { source: "restore", actor, reason: `Restored version ${version} as a draft` });
  return { restored: version };
}

// ------------------------------------------------------------------ import / export / templates
export async function exportCurrent(uid: string, format: "yaml" | "json") {
  const model = await ensureModel(uid);
  const versions = await listVersions(uid);
  return exportModel(model, format, { exported_at: new Date().toISOString(), approved_version: versions.find((v) => v.kind === "approved")?.version ?? null });
}
export async function previewImport(uid: string, text: string) {
  const cur = await ensureModel(uid);
  const { model, errors } = parseImport(text, cur.domain);
  return { errors, diff: model ? diffModels(cur, model) : null, empty: model ? isEmptyDiff(diffModels(cur, model)) : false };
}
export async function applyImport(uid: string, text: string, actor: string) {
  const cur = await ensureModel(uid);
  const { model, errors } = parseImport(text, cur.domain);
  if (!model) throw new HttpError(400, errors.join(" "));
  const next: ContextModel = { ...model, items: model.items.map((i) => ({ ...i, status: i.status === "active" ? "draft" : i.status })) };
  await commit(uid, cur, next, { source: "import", actor, reason: "Imported a model file" });
  return { diff: diffModels(cur, next) };
}
/** What the current template (and Step 1) would add or change, as a reviewable proposal. */
export async function templateUpdates(uid: string, create: boolean) {
  const cur = await ensureModel(uid);
  const actions = updatesFrom(cur, await freshDraft(uid, cur.domain));
  const r = applyModelActions(cur, actions, { kind: "template", note: "Template update" });
  const id = create && actions.length ? await propose(uid, "template", "Template updates", "Items the industry template or your Step 1 answers add or change, where you haven't edited them.", actions) : null;
  return { count: actions.length, preview: r.done, proposal: id };
}

export async function markLaunched(uid: string, actor: string) {
  await q("UPDATE ctx.model_meta SET launched_at = now(), launched_by = $2 WHERE workspace_id = $1", [uid, actor]);
  return { ok: true };
}
