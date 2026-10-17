/**
 * The context database's storage. Every fragment lives in three stores:
 *   structured  ctx.fragments         (type, section, payload, trust, strengths, versions)
 *   vector      ctx.fragment_vectors  (embedding of the lean text + metadata)
 *   text        ctx.fragment_text     (lean text + tsvector + pointer to the original span)
 * Links live in ctx.links. A workspace is one person's context database.
 */
import type { PoolClient } from "pg";
import { one, q, tx } from "../db";
import { embed } from "./embed";
import type { Extraction } from "./extract";
import type { ConflictResolution, Fragment, Link, LinkKind } from "./types";
import { textOf } from "./types";

export interface Memory {
  fragments: Fragment[];
  links: Link[];
  vectors: Map<string, number[]>;
  resolutions: ConflictResolution[];
}

export interface WorkspaceMeta {
  loaded_docs: string[];
  resolved_conflicts: ConflictResolution[];
  corrections: number;
  last_consolidated_at: string | null;
}

const FRAG_COLS = [
  "id", "workspace_id", "type", "section", "subject", "key", "title", "original_text", "lean_text", "use_lean", "payload", "source_id",
  "source_span", "owner", "trust_grade", "confidence", "scope", "valid_from", "valid_to", "version", "status", "established", "fresh", "tier",
  "use_count", "last_used_at",
] as const;

function fragValues(ws: string, f: Fragment): unknown[] {
  return FRAG_COLS.map((c) => {
    if (c === "workspace_id") return ws;
    const v = (f as unknown as Record<string, unknown>)[c];
    return c === "payload" || c === "source_span" ? JSON.stringify(v ?? null) : v ?? null;
  });
}

async function insertFragment(c: PoolClient, ws: string, f: Fragment) {
  const ph = FRAG_COLS.map((_, i) => `$${i + 1}`).join(",");
  const updates = FRAG_COLS.filter((c) => c !== "id" && c !== "workspace_id").map((c) => `${c} = EXCLUDED.${c}`).join(", ");
  await c.query(`INSERT INTO ctx.fragments (${FRAG_COLS.join(",")}) VALUES (${ph}) ON CONFLICT (id) DO UPDATE SET ${updates}, updated_at = now()`, fragValues(ws, f));
  const text = textOf(f);
  const meta = { type: f.type, section: f.section, subject: f.subject, source: f.source_id, trust: f.trust_grade, key: f.key };
  await c.query(
    `INSERT INTO ctx.fragment_vectors (fragment_id, workspace_id, embedding, meta) VALUES ($1,$2,$3,$4)
     ON CONFLICT (fragment_id) DO UPDATE SET embedding = EXCLUDED.embedding, meta = EXCLUDED.meta`,
    [f.id, ws, embed(`${f.title} ${text} ${((f.payload.triggers as string[]) ?? []).join(" ")}`), meta],
  );
  await c.query(
    `INSERT INTO ctx.fragment_text (fragment_id, workspace_id, lean_text, tsv, meta, original_pointer)
     VALUES ($1,$2,$3, to_tsvector('english', $4), $5, $6)
     ON CONFLICT (fragment_id) DO UPDATE SET lean_text = EXCLUDED.lean_text, tsv = EXCLUDED.tsv, meta = EXCLUDED.meta, original_pointer = EXCLUDED.original_pointer`,
    [f.id, ws, text, `${f.title} ${text} ${((f.payload.triggers as string[]) ?? []).join(" ")}`, meta, JSON.stringify(f.source_span)],
  );
}

async function insertLink(c: PoolClient, ws: string, l: Link) {
  await c.query(
    `INSERT INTO ctx.links (workspace_id, src, dst, kind, strength) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (workspace_id, src, dst, kind) DO UPDATE SET strength = EXCLUDED.strength`,
    [ws, l.src, l.dst, l.kind, l.strength],
  );
}

/** Replace the fragments extracted from documents; learned rules and branches survive. */
export async function saveExtraction(ws: string, ex: Extraction, docIds: string[]) {
  await tx(async (c) => {
    await c.query("INSERT INTO ctx.workspace_meta (workspace_id) VALUES ($1) ON CONFLICT DO NOTHING", [ws]);
    // Keep strengths/tier/status for fragments that already existed (re-extraction must not reset memory).
    const prev = await c.query(`SELECT id, established, fresh, tier, use_count, last_used_at, status, version FROM ctx.fragments WHERE workspace_id = $1`, [ws]);
    const keep = new Map(prev.rows.map((r) => [r.id, r]));
    await c.query(`DELETE FROM ctx.fragments WHERE workspace_id = $1 AND type <> 'learned_rule' AND payload->>'branch' IS NULL AND payload->>'pinned' IS NULL`, [ws]);
    for (const f of ex.fragments) {
      const k = keep.get(f.id);
      const merged = k ? { ...f, established: k.established, fresh: k.fresh, tier: k.tier, use_count: k.use_count, last_used_at: k.last_used_at, status: k.status, version: k.version } : f;
      await insertFragment(c, ws, merged);
    }
    for (const l of ex.links) await insertLink(c, ws, l);
    await reattachLearned(c, ws);
    await c.query(`UPDATE ctx.workspace_meta SET loaded_docs = $2, updated_at = now() WHERE workspace_id = $1`, [ws, docIds]);
  });
}

async function reattachLearned(c: PoolClient, ws: string) {
  const learned = await c.query(`SELECT id, payload FROM ctx.fragments WHERE workspace_id = $1 AND (type = 'learned_rule' OR payload->>'branch' IS NOT NULL)`, [ws]);
  for (const r of learned.rows) {
    for (const key of (r.payload.related_keys as string[]) ?? []) {
      const targets = await c.query(`SELECT id FROM ctx.fragments WHERE workspace_id = $1 AND key = $2 AND id <> $3`, [ws, key, r.id]);
      for (const t of targets.rows) await insertLink(c, ws, { src: r.id, dst: t.id, kind: r.payload.branch ? "branch_of" : "derived_from", strength: 0.6 });
    }
  }
}

export async function upsertFragment(ws: string, f: Fragment, links: Link[] = []) {
  await tx(async (c) => {
    await insertFragment(c, ws, f);
    for (const l of links) await insertLink(c, ws, l);
  });
}

function rowToFragment(r: Record<string, unknown>): Fragment {
  return {
    ...(r as unknown as Fragment),
    valid_from: r.valid_from ? String(r.valid_from).slice(0, 10) : null,
    valid_to: r.valid_to ? String(r.valid_to).slice(0, 10) : null,
    last_used_at: r.last_used_at ? new Date(r.last_used_at as string).toISOString() : null,
  };
}

export async function loadFragments(ws: string, includeInactive = false): Promise<Fragment[]> {
  const rows = await q(
    `SELECT ${FRAG_COLS.filter((c) => c !== "workspace_id").join(", ")} FROM ctx.fragments WHERE workspace_id = $1 ${includeInactive ? "" : "AND status = 'active'"} ORDER BY source_id, id`,
    [ws],
  );
  return rows.map(rowToFragment);
}

export async function loadFragment(ws: string, id: string): Promise<Fragment | null> {
  const r = await one(`SELECT ${FRAG_COLS.filter((c) => c !== "workspace_id").join(", ")} FROM ctx.fragments WHERE workspace_id = $1 AND id = $2`, [ws, id]);
  return r ? rowToFragment(r) : null;
}

export async function loadLinks(ws: string): Promise<Link[]> {
  return q<Link>("SELECT src, dst, kind, strength FROM ctx.links WHERE workspace_id = $1", [ws]);
}

export async function loadMemory(ws: string): Promise<Memory> {
  const [fragments, links, vecRows, meta] = await Promise.all([
    loadFragments(ws, true),
    loadLinks(ws),
    q<{ fragment_id: string; embedding: number[] }>("SELECT fragment_id, embedding FROM ctx.fragment_vectors WHERE workspace_id = $1", [ws]),
    getMeta(ws),
  ]);
  return { fragments, links, vectors: new Map(vecRows.map((r) => [r.fragment_id, r.embedding])), resolutions: meta.resolved_conflicts };
}

/** Postgres full-text search over the text store. */
export async function textSearch(ws: string, question: string, limit = 12): Promise<{ id: string; rank: number }[]> {
  const words = (question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).slice(0, 20);
  if (!words.length) return [];
  const rows = await q<{ fragment_id: string; rank: number }>(
    `SELECT t.fragment_id, ts_rank(t.tsv, to_tsquery('english', $2)) AS rank
     FROM ctx.fragment_text t JOIN ctx.fragments f ON f.id = t.fragment_id
     WHERE t.workspace_id = $1 AND f.status = 'active' AND t.tsv @@ to_tsquery('english', $2)
     ORDER BY rank DESC LIMIT $3`,
    [ws, words.join(" | "), limit],
  );
  return rows.map((r) => ({ id: r.fragment_id, rank: r.rank }));
}

export async function getMeta(ws: string): Promise<WorkspaceMeta> {
  const r = await one<WorkspaceMeta>("SELECT loaded_docs, resolved_conflicts, corrections, last_consolidated_at FROM ctx.workspace_meta WHERE workspace_id = $1", [ws]);
  return r ?? { loaded_docs: [], resolved_conflicts: [], corrections: 0, last_consolidated_at: null };
}

export async function setResolutions(ws: string, res: ConflictResolution[]) {
  await q(
    `INSERT INTO ctx.workspace_meta (workspace_id, resolved_conflicts) VALUES ($1, $2)
     ON CONFLICT (workspace_id) DO UPDATE SET resolved_conflicts = EXCLUDED.resolved_conflicts, updated_at = now()`,
    [ws, JSON.stringify(res)],
  );
}

export async function bumpCorrections(ws: string) {
  await q("UPDATE ctx.workspace_meta SET corrections = corrections + 1 WHERE workspace_id = $1", [ws]);
}

/** Change a fragment and keep the previous version. */
export async function updateFragment(ws: string, id: string, patch: Partial<Fragment>, reason: string, newVersion = false) {
  const f = await loadFragment(ws, id);
  if (!f) throw new Error(`fragment ${id} not found`);
  await tx(async (c) => {
    if (newVersion) {
      await c.query(`INSERT INTO ctx.fragment_versions (fragment_id, version, lean_text, payload, reason) VALUES ($1,$2,$3,$4,$5)`, [
        f.id, f.version, f.lean_text, JSON.stringify(f.payload), reason,
      ]);
    }
    const next = { ...f, ...patch, version: newVersion ? f.version + 1 : f.version };
    await insertFragment(c, ws, next);
  });
}

export async function fragmentVersions(id: string) {
  return q<{ version: number; lean_text: string; payload: unknown; reason: string; created_at: string }>(
    "SELECT version, lean_text, payload, reason, created_at FROM ctx.fragment_versions WHERE fragment_id = $1 ORDER BY version DESC",
    [id],
  );
}

export async function adjustLinks(ws: string, ids: string[], delta: number, kinds?: LinkKind[]) {
  if (!ids.length) return;
  await q(
    `UPDATE ctx.links SET strength = LEAST(1, GREATEST(0.05, strength + $3))
     WHERE workspace_id = $1 AND src = ANY($2) AND dst = ANY($2) ${kinds ? "AND kind = ANY($4)" : ""}`,
    kinds ? [ws, ids, delta, kinds] : [ws, ids, delta],
  );
}

export async function upsertLinks(ws: string, links: Link[]) {
  await tx(async (c) => {
    for (const l of links) await insertLink(c, ws, l);
  });
}

export async function recordUse(ws: string, ids: string[]) {
  if (!ids.length) return;
  await q(
    `UPDATE ctx.fragments SET use_count = use_count + 1, last_used_at = now(), fresh = LEAST(1, fresh + 0.25) WHERE workspace_id = $1 AND id = ANY($2)`,
    [ws, ids],
  );
}

export async function setStrengths(ws: string, rows: { id: string; established: number; fresh: number; tier: string }[]) {
  await tx(async (c) => {
    for (const r of rows) {
      await c.query("UPDATE ctx.fragments SET established = $3, fresh = $4, tier = $5 WHERE workspace_id = $1 AND id = $2", [ws, r.id, r.established, r.fresh, r.tier]);
    }
    await c.query("UPDATE ctx.workspace_meta SET last_consolidated_at = now() WHERE workspace_id = $1", [ws]);
  });
}

export async function clearWorkspace(ws: string) {
  await q("DELETE FROM ctx.fragments WHERE workspace_id = $1", [ws]);
  await q("DELETE FROM ctx.workspace_meta WHERE workspace_id = $1", [ws]);
  await q("DELETE FROM ctx.query_log WHERE workspace_id = $1", [ws]);
}

export function memoryFromExtraction(ex: Extraction, resolutions: ConflictResolution[] = []): Memory {
  return {
    fragments: ex.fragments,
    links: ex.links,
    vectors: new Map(ex.fragments.map((f) => [f.id, embed(`${f.title} ${textOf(f)} ${((f.payload.triggers as string[]) ?? []).join(" ")}`)])),
    resolutions,
  };
}
