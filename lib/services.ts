/**
 * Application services. API routes stay thin: auth + parse + call one of these.
 * Every function takes the workspace/user id explicitly so tests can drive them
 * against a real Postgres without HTTP.
 */
import { one, q } from "./db";
import { HttpError } from "./auth/session";
import type { ModelAction } from "./model/apply";
import { clearModel, editModel, ensureModel, loadModel, modelReadiness, syncWithProfile } from "./model/service";
import { filingFor, modelChecks, modelGaps, modelUsed, proposeFromExtraction, proposeFromFeedback } from "./model/downstream";
import { listDomains, loadPack, loadQuestions, readDoc, readSourceBytes, type DomainPack } from "./content";
import { isBinaryPreviewable, mimeOf, previewBytes } from "./files/preview";
import { llmAvailable } from "./ai/claude";
import { answer, type Answer } from "./engine/answer";
import { loadCatalog } from "./engine/catalog";
import { extract } from "./engine/extract";
import { healthCheck } from "./engine/health";
import { profile as buildProfile, type IntentProfile, type IntentState } from "./engine/intent";
import { checkLean } from "./engine/lean";
import { buildVariants, parseHint, propose, scoreVariants, type Proposal } from "./engine/learn";
import { runLadder, type LadderResult } from "./engine/ladder";
import { messinessReport, type Issue } from "./engine/messiness";
import { clusterIssues, gapPlans, gapRule, gapRuleId, rootCauses, type GapStrategyId } from "./engine/rca";
import { explain, extractionIssues, issueKey, resolutionActions, resolutionPlans, sameTerm } from "./engine/resolve";
import { contextReadiness } from "./engine/ready";
import { AREAS, annotate, annotateRows } from "./extract/annotate";
import { extractionKpis } from "./extract/kpis";
import { DEFAULT_DOMAIN, hasModule, mod, recognizerFor } from "./domains";
import { retrieve } from "./engine/retrieve";
import { route } from "./engine/router";
import { coverage, defaultTerms, listResources, readResource } from "./engine/sources";
import { fmtSize, isTextual, previewText, previewUpload, resolveTable, systemsFor, tableCounts, type Upload } from "./engine/systems";
import {
  adjustLinks, bumpCorrections, getMeta, loadFragments, loadLinks, loadMemory, recordUse, saveExtraction, setResolutions, setStrengths,
  textSearch, updateFragment, upsertFragment, upsertLinks, fragmentVersions,
} from "./engine/store";
import { consolidate, type Signals } from "./engine/tiers";
import { textOf, tokens, type ConflictResolution, type Fragment, type Link } from "./engine/types";

export const DOMAIN = DEFAULT_DOMAIN;
export const ALL_DOCS = (domain = DOMAIN) => loadPack(domain).documents.map((d) => d.id);

/** The industry a workspace runs on: the one chosen in Step 1 when it has data, else the drilling demo. */
export async function domainOf(uid: string): Promise<string> {
  const d = (await getProfile(uid))?.domain;
  return hasModule(d) ? d : DOMAIN;
}

/** Switching industry starts a fresh context database: fragments, links, queries and resolutions belong to one domain's data. */
export async function resetWorkspace(uid: string) {
  await q("DELETE FROM ctx.links WHERE workspace_id = $1", [uid]);
  await q("DELETE FROM ctx.fragments WHERE workspace_id = $1", [uid]);
  await q("DELETE FROM ctx.query_log WHERE workspace_id = $1", [uid]);
  await q("DELETE FROM ctx.workspace_meta WHERE workspace_id = $1", [uid]);
  await clearModel(uid);
}

// ------------------------------------------------------------------ packs, state, profile
export function packsSummary() {
  return listDomains().map((d) => {
    const p = loadPack(d);
    return { domain: d, name: p.name, app_name: p.app_name, summary: p.summary, hasData: hasModule(d) && p.documents.length > 0 };
  });
}

/** The parts of a pack the browser needs (no file paths). */
export function clientPack(domain: string): DomainPack {
  const p = loadPack(domain);
  return { ...p, documents: p.documents.map((d) => ({ ...d, file: "" })), tables: hasModule(domain) ? mod(domain).ui.tables : undefined };
}

export async function loadState(uid: string) {
  return (await one<{ state: Record<string, unknown> }>("SELECT state FROM app_state WHERE user_id = $1", [uid]))?.state ?? {};
}

export async function saveState(uid: string, state: Record<string, unknown>) {
  const json = JSON.stringify(state);
  if (json.length > 200_000) throw new Error("state too large");
  await q(
    `INSERT INTO app_state (user_id, state) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
    [uid, json],
  );
}

export async function getProfile(uid: string): Promise<IntentProfile | null> {
  return (await one<{ profile: IntentProfile }>("SELECT profile FROM intent_profiles WHERE user_id = $1", [uid]))?.profile ?? null;
}

/** Save intent_profile.json, queue confirmed questions for the eval set, and pin team definitions as fragments. */
export async function saveProfile(uid: string, st: IntentState) {
  const pack = loadPack(st.domain);
  const prof = buildProfile(pack, st);
  const before = await domainOf(uid);
  const after = hasModule(pack.domain) ? pack.domain : DOMAIN;
  if (before !== after) await resetWorkspace(uid);
  await q(
    `INSERT INTO intent_profiles (user_id, profile) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET profile = EXCLUDED.profile, updated_at = now()`,
    [uid, JSON.stringify(prof)],
  );
  let queued = 0;
  for (const cq of prof.confirmed_questions) {
    const r = await q("INSERT INTO eval_candidates (user_id, question, source, personas) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id", [
      uid, cq.text, `intent:${cq.source}`, cq.personas,
    ]);
    queued += r.length;
  }
  await q(`DELETE FROM ctx.fragments WHERE workspace_id = $1 AND payload->>'pinned' = 'true'`, [uid]);
  let pinned = 0;
  if (hasModule(pack.domain)) {
    for (const d of prof.pinned_definitions) {
      if (!d.concept) continue;
      const rec = recognizerFor(pack.domain, d.concept.key);
      const text = `Team definition (pinned in Step 1): ${d.term} — ${d.label}. ${d.definition}`;
      const f: Fragment = {
        id: `${uid}:intent:${d.concept.key}${d.concept.scope ? `.${d.concept.scope}` : ""}`, type: "definition", section: rec?.section ?? "intent", subject: rec?.subject ?? d.term,
        key: d.concept.key, title: `Team: ${d.term} = ${d.label}`, original_text: text, lean_text: `${d.term}: ${d.definition}`, use_lean: true,
        payload: { ...d.concept.payload, pinned: true, triggers: [d.term, ...(rec?.triggers ?? [])] }, source_id: "intent_profile", source_span: null,
        owner: "Team (Step 1)", trust_grade: "B", confidence: 0.85, scope: d.concept.scope ?? null, valid_from: new Date().toISOString().slice(0, 10),
        valid_to: null, version: 1, status: "active", established: 0.5, fresh: 0.8, tier: "on_probation", use_count: 0, last_used_at: null,
      };
      await upsertFragment(uid, f);
      pinned++;
    }
  }
  // Keep the context database (Step 2) in step with Step 1 without overwriting anyone's edits.
  if (before === after) await syncWithProfile(uid);
  return { profile: prof, queued, pinned, domain: after, reset: before !== after };
}

// ------------------------------------------------------------------ Step 2 & 3
export async function sourcesView(uid: string) {
  const prof = await getProfile(uid);
  const domain = hasModule(prof?.domain) ? prof!.domain : DOMAIN;
  const pack = loadPack(domain);
  const cat = await loadCatalog(domain);
  const terms = prof?.priority_terms?.length ? prof.priority_terms.filter((t) => pack.key_terms.some((k) => k.term === t) || pack.ambiguous_terms.some((a) => a.term === t)) : defaultTerms(pack);
  const cov = coverage(pack, cat, terms.length ? terms : defaultTerms(pack));
  const [counts, uploads] = await Promise.all([tableCounts(cat), listUploads(uid)]);
  return { domain, company: mod(domain).company, terms, fromProfile: !!prof, ...cov, systems: systemsFor(pack, cat, counts, uploads) };
}

export async function sourcePreview(uid: string, uri: string) {
  if (uri.startsWith("upload://")) {
    const u = await one<Upload & { data: Buffer | null }>("SELECT id, name, mime, size, content, data, created_at FROM ctx.uploads WHERE id = $1 AND workspace_id = $2", [Number(uri.slice(9)) || 0, uid]);
    if (!u) throw new HttpError(404, "unknown file");
    return { source: { uri, name: u.name, kind: "file" }, mime: u.mime, size: u.size, ...previewUpload(u) };
  }
  const domain = await domainOf(uid);
  if (uri.startsWith("source://")) {
    const [system, ...rest] = uri.slice(9).split("/");
    const name = rest.at(-1)!;
    const bytes = readSourceBytes(domain, system, rest.join("/"));
    if (bytes === null) throw new HttpError(404, "unknown file");
    return { source: { uri, name, kind: "file" }, ...(isBinaryPreviewable(name) ? previewBytes(name, bytes) : previewText(name, bytes.toString("utf8"))) };
  }
  const pack = loadPack(domain);
  const cat = await loadCatalog(domain);
  const t = resolveTable(pack, cat, uri);
  const src = t ? listResources(pack, cat).find((s) => s.table === t.table) : listResources(pack, cat).find((s) => s.uri === uri);
  if (!src) throw new HttpError(404, "unknown source");
  const schema = src.table ? cat.byTable[src.table].map((c) => ({ name: c.name, type: c.type })) : undefined;
  return { source: src, schema, latest: t?.latest ?? null, ...(await readResource(pack, src, 25, cat.schema, t?.latest)) };
}

const MAX_UPLOAD = 2 * 1024 * 1024;
export const listUploads = (uid: string) =>
  q<Upload>("SELECT id, name, mime, size, NULL AS content, created_at FROM ctx.uploads WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 200", [uid]);

/** Step 2 "Files": keep an uploaded file; its text when it's readable, otherwise just the listing. */
export async function uploadFile(uid: string, name: string, mime: string, bytes: Uint8Array) {
  if (bytes.byteLength > MAX_UPLOAD) throw new HttpError(413, `Files up to ${fmtSize(MAX_UPLOAD)} for now.`);
  const clean = name.replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 200) || "file";
  let content: string | null = null;
  if (isTextual(clean, mime)) {
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      content = null;
    }
  }
  // PDFs, Office files and images keep their bytes: they're read for the preview and can be downloaded.
  const data = content === null && isBinaryPreviewable(clean) ? Buffer.from(bytes) : null;
  const row = await one<{ id: number }>("INSERT INTO ctx.uploads (workspace_id, name, mime, size, content, data) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", [uid, clean, mime || mimeOf(clean), bytes.byteLength, content, data]);
  return { id: row!.id, uri: `upload://${row!.id}`, name: clean, previewable: content !== null || data !== null };
}

/** The file itself, for downloads and images. Only sample files and this workspace's uploads. */
export async function sourceRaw(uid: string, uri: string): Promise<{ name: string; mime: string; bytes: Buffer }> {
  if (uri.startsWith("upload://")) {
    const u = await one<{ name: string; mime: string; content: string | null; data: Buffer | null }>("SELECT name, mime, content, data FROM ctx.uploads WHERE id = $1 AND workspace_id = $2", [Number(uri.slice(9)) || 0, uid]);
    const bytes = u?.data ?? (u?.content != null ? Buffer.from(u.content, "utf8") : null);
    if (!u || !bytes) throw new HttpError(404, "unknown file");
    // The type comes from the name (never the browser-supplied one), so nothing can be served as HTML.
    return { name: u.name, mime: mimeOf(u.name), bytes };
  }
  if (uri.startsWith("source://")) {
    const [system, ...rest] = uri.slice(9).split("/");
    const bytes = readSourceBytes(await domainOf(uid), system, rest.join("/"));
    if (!bytes) throw new HttpError(404, "unknown file");
    return { name: rest.at(-1)!, mime: mimeOf(rest.at(-1)!), bytes };
  }
  if (uri.startsWith("file://")) {
    const domain = await domainOf(uid);
    const doc = loadPack(domain).documents.find((d) => `file://${d.file}` === uri);
    if (!doc) throw new HttpError(404, "unknown file");
    return { name: doc.file.split("/").pop()!, mime: mimeOf(doc.file), bytes: Buffer.from(readDoc(domain, doc.id), "utf8") };
  }
  throw new HttpError(400, "Only files can be downloaded.");
}

export async function deleteUpload(uid: string, id: number) {
  await q("DELETE FROM ctx.uploads WHERE id = $1 AND workspace_id = $2", [id, uid]);
  return { ok: true };
}

/**
 * Step 5: the mess in the data, clustered; which extracted tags it makes unreliable (root
 * causes); and ranked ways to handle each data gap. Standards from the context database
 * (ID patterns, units, unmapped columns) join the generic checks.
 */
export async function messinessView(uid: string) {
  const domain = await domainOf(uid);
  const pack = loadPack(domain);
  const cat = await loadCatalog(domain);
  const model = await ensureModel(uid);
  const [generic, standards, fragments, mem, ready, gapsInModel] = await Promise.all([messinessReport(pack, cat), modelChecks(uid), loadFragments(uid, true), loadMemory(uid), modelReadiness(uid), modelGaps(uid)]);
  const issues: Issue[] = [
    ...generic,
    ...standards.map((c) => ({ check: c.check, severity: c.severity, source: c.table, column: c.column, count: c.count, message: c.detail, details: c.item ? { item: c.item } : undefined })),
    // How documents were tagged and extracted can make tags messy too.
    ...extractionIssues(fragments, pack.documents, model),
  ];
  const extracted = fragments.some((f) => f.source_id !== "intent_profile" && f.status !== "rejected");
  const causes = rootCauses(issues, fragments, model, filingFor(model, fragments));
  const gaps = gapPlans(issues, cat, model, pack);
  // A decision is the gap rule a person chose in this step; it's resolved once that rule is approved (active).
  const decisions: Record<string, { strategy: string | null; status: string; ruleId: string }> = {};
  for (const g of gaps) {
    const ruleId = gapRuleId(g.table, g.column);
    const rule = model.items.find((i) => i.id === ruleId && i.status !== "deprecated");
    if (rule) decisions[`${g.table}.${g.column}`] = { strategy: rule.spec?.strategy ? String(rule.spec.strategy) : null, status: rule.status, ruleId };
  }
  // Every issue: a plain-English explanation, ranked ways to resolve it, and how it was resolved (if it was).
  const plans = resolutionPlans(issues, cat, model, pack);
  const explanations = issues.map(explain);
  const ruleIds = plans.map((p) => p.ruleId);
  const changes = await q<{ item_id: string; actor: string | null; at: string }>("SELECT DISTINCT ON (item_id) item_id, actor, at FROM ctx.model_changes WHERE workspace_id = $1 AND item_id = ANY($2) ORDER BY item_id, at DESC", [uid, ruleIds]);
  const resolutions: Record<string, { strategy: string; label: string; effect: string; chosenBy: string; by: string | null; at: string | null; status: string; ruleId: string }> = {};
  for (const p of plans) {
    const rule = model.items.find((i) => i.id === p.ruleId && i.status !== "deprecated");
    if (!rule) continue;
    const st = p.strategies.find((x) => x.id === String(rule.spec?.strategy ?? ""));
    const ch = changes.find((c) => c.item_id === p.ruleId);
    resolutions[p.key] = { strategy: String(rule.spec?.strategy ?? ""), label: st?.label ?? String(rule.spec?.statement ?? "Resolved"), effect: String(rule.spec?.effect ?? st?.effect ?? ""), chosenBy: String(rule.spec?.chosenBy ?? "person"), by: ch?.actor ?? null, at: ch?.at ?? null, status: rule.status, ruleId: p.ruleId };
  }
  const tables = new Set(issues.filter((i) => cat.tables.includes(i.source)).map((i) => i.source));
  const columns = new Set(issues.filter((i) => cat.tables.includes(i.source) && i.column).flatMap((i) => i.column!.split(/,\s*|\s*\/\s*/).map((c) => `${i.source}.${c}`)));
  // Rows: only checks that count rows (duplicates, versions, blanks, stale statuses); unit and mapping checks count groups or columns.
  const rowsAffected = issues.filter((i) => ["duplicates", "versioned_rows", "nulls", "stale_status"].includes(i.check)).reduce((a, i) => a + i.count, 0);
  const tagIds = new Set(causes.map((c) => c.tag.id));
  const questions = [...new Set(model.items.filter((i) => tagIds.has(i.id)).flatMap((i) => i.usage?.questions ?? []))];
  // Health of the extracted knowledge. Low-confidence and very short pieces are already issues in
  // the Extraction & tagging cluster above, so they're listed once, there.
  const report = await healthCheck(mem, cat);
  const health = report.issues.filter((h) => h.kind !== "low_confidence" && h.kind !== "too_short");
  const open = health.filter((h) => h.kind === "conflict" && !h.title.startsWith("Resolved")).length;
  const flagged = new Set(health.filter((h) => ["too_long", "orphan", "stale", "pending_review"].includes(h.kind)).flatMap((h) => h.fragments));
  const readiness = contextReadiness({
    questions: { total: ready.total, covered: ready.covered }, modelBlockers: ready.blockers, approved: ready.approved,
    issues: plans.map((p, k) => ({ severity: issues[k].severity, resolved: !!resolutions[p.key] })),
    conflicts: { open, settled: mem.resolutions.length },
    tables: { total: cat.tables.length, explained: cat.tables.length - health.filter((h) => h.kind === "dragons").length },
    knowledge: { active: mem.fragments.filter((f) => f.status === "active" && f.source_id !== "intent_profile").length, flagged: flagged.size },
    extracted,
  });
  return {
    readiness,
    health,
    modelGaps: gapsInModel,
    issues,
    clusters: clusterIssues(issues),
    rootCauses: causes,
    gaps,
    decisions,
    plans,
    explanations,
    resolutions,
    extracted,
    kpis: {
      high: issues.filter((i) => i.severity === "high").length,
      rowsAffected, tables: tables.size, columns: columns.size,
      tagsAffected: causes.length, questionsAffected: questions,
      decided: Object.keys(decisions).length, resolved: Object.values(decisions).filter((d) => d.status === "active").length, gaps: gaps.length,
      issuesResolved: Object.keys(resolutions).length, approved: Object.values(resolutions).filter((r) => r.status === "active").length,
    },
  };
}

/**
 * Resolve one issue: a person's choice, or Wis's recommendation ("Resolve with AI"). It is
 * recorded as a rule in the context database (who, when, what it does); choices about an
 * extracted piece also set that piece's review status.
 */
export async function resolveIssue(uid: string, key: string, strategy: string | null, actor: string, byAI: boolean) {
  const v = await messinessView(uid);
  const k = v.issues.findIndex((i) => issueKey(i) === key);
  if (k < 0) throw new HttpError(404, "That issue is no longer in the data.");
  const plan = v.plans[k], issue = v.issues[k];
  const chosen = byAI ? plan.recommended : strategy;
  if (!chosen || !plan.strategies.some((s) => s.id === chosen)) throw new HttpError(400, "That way of resolving it doesn't apply here.");
  if (chosen === "review") for (const id of plan.fragmentIds) await updateFragment(uid, id, { status: "pending" }, "flagged for review in Step 5", true);
  if (chosen === "reject") for (const id of plan.fragmentIds) await reviewFragment(uid, id, "reject");
  const exists = (await loadModel(uid))?.items.some((i) => i.id === plan.ruleId) ?? false;
  const r = await editModel(uid, resolutionActions(issue, plan, chosen, byAI, exists), byAI ? "Wis" : actor, byAI ? `Resolved by Wis for ${actor}: ${plan.title}` : `Resolved: ${plan.title}`, byAI ? "wis" : "human");
  // Keeping each team's meaning settles the tested conflict about the same term too.
  if (issue.check === "term_clash" && chosen === "scoped") {
    for (const h of v.health) if (h.kind === "conflict" && h.conflictKey && !h.title.startsWith("Resolved") && sameTerm(issue.column ?? "", h.conflictKey)) await resolveConflict(uid, { key: h.conflictKey, mode: "branch", default_scope: null });
  }
  return { ...r, strategy: chosen, label: plan.strategies.find((s) => s.id === chosen)!.label };
}

/** Turn the chosen way of handling a data gap into a rule in the context database. */
export async function applyGapStrategy(uid: string, table: string, column: string, strategy: GapStrategyId, actor: string) {
  const { gaps } = await messinessView(uid);
  const plan = gaps.find((g) => g.table === table && g.column === column);
  if (!plan) throw new HttpError(404, "That gap is no longer in the data.");
  if (!plan.strategies.some((s) => s.id === strategy)) throw new HttpError(400, "That way of handling it doesn't apply here.");
  const [add, ...links] = gapRule(plan, strategy);
  const item = (add as Extract<ModelAction, { type: "add_item" }>).item;
  // Choosing again replaces the earlier choice instead of failing on a duplicate.
  const exists = (await loadModel(uid))?.items.some((i) => i.id === item.id);
  const actions: ModelAction[] = exists ? [{ type: "update_item", id: item.id!, patch: { description: item.description, spec: item.spec } }] : [add, ...links];
  return editModel(uid, actions, actor, `Data gap: ${table}.${column}`, "human");
}

// ------------------------------------------------------------------ Step 4
export async function extractWorkspace(uid: string, docIds?: string[], useLLM = false) {
  const prof = await getProfile(uid);
  const domain = await domainOf(uid);
  const all = ALL_DOCS(domain);
  docIds = (docIds ?? all).filter((d) => all.includes(d));
  const ex = await extract(docIds, { domain, idPrefix: uid, priorityTerms: prof?.priority_terms ?? [], useLLM, userId: uid });
  await saveExtraction(uid, ex, docIds);
  await proposeFromExtraction(uid);
  return { fragments: ex.fragments.length, links: ex.links.length, mode: ex.mode };
}

export async function contextView(uid: string) {
  const [fragments, links, meta, domain] = await Promise.all([loadFragments(uid, true), loadLinks(uid), getMeta(uid), domainOf(uid)]);
  const leanChecks = Object.fromEntries(fragments.map((f) => [f.id, checkLean(f.original_text, f.lean_text)]));
  const byType: Record<string, number> = {}, bySection: Record<string, number> = {};
  let orig = 0, sent = 0;
  for (const f of fragments.filter((g) => g.status !== "rejected")) {
    byType[f.type] = (byType[f.type] ?? 0) + 1;
    bySection[f.section] = (bySection[f.section] ?? 0) + 1;
    orig += tokens(f.original_text);
    sent += tokens(textOf(f));
  }
  const docsTokens = meta.loaded_docs.reduce((s, d) => s + tokens(safeDoc(domain, d)), 0);
  const pack = loadPack(domain);
  const [model, prof] = await Promise.all([meta.loaded_docs.length ? ensureModel(uid) : loadModel(uid), getProfile(uid)]);
  const filing = filingFor(model, fragments);
  const kpis = extractionKpis({
    fragments, links, filing, model,
    loaded: pack.documents.filter((d) => meta.loaded_docs.includes(d.id)),
    docText: (id) => safeDoc(domain, id),
    questions: prof?.confirmed_questions.map((q) => q.text) ?? [],
  });
  const cat = await loadCatalog(domain).catch(() => null);
  const annotations = annotate(fragments, model, filing, pack.documents, (id) => safeDoc(domain, id), cat);
  const tables = cat ? cat.tables.map((t) => ({ name: t, mapped: cat.byTable[t].filter((c) => model?.items.some((i) => i.family === "field" && (((i.spec?.columns as string[] | undefined) ?? []).includes(c.name) || i.name === c.name))).length, columns: cat.byTable[t].length })) : [];
  return { domain, filing, kpis, annotations, areas: AREAS, tables, documents: pack.documents.map((d) => ({ id: d.id, title: d.title })), fragments, links, leanChecks, byType, bySection, tokens: { original: orig, lean: sent, saved: orig - sent, documents: docsTokens }, loadedDocs: meta.loaded_docs, llm: llmAvailable() };
}

/** Rows of one connected table, unchanged, annotated with the context database's fields, entities and rules. */
export async function tableRecords(uid: string, table: string, offset = 0, limit = 20) {
  const domain = await domainOf(uid);
  const cat = await loadCatalog(domain);
  if (!cat.tables.includes(table)) throw new HttpError(404, "No such table in the connected data.");
  const model = await loadModel(uid);
  const [{ n }] = await q<{ n: number }>(`SELECT COUNT(*)::int n FROM ${cat.schema}."${table}"`);
  const rows = await q<Record<string, unknown>>(`SELECT * FROM ${cat.schema}."${table}" ORDER BY 1 LIMIT $1 OFFSET $2`, [Math.min(limit, 50), Math.max(0, offset)]);
  return annotateRows(table, rows, n, offset, cat, model);
}

export async function reviewFragment(uid: string, id: string, action: "accept" | "reject" | "approve" | "archive") {
  const status = action === "reject" ? "rejected" : action === "archive" ? "superseded" : "active";
  const patch: Partial<Fragment> = { status };
  if (action === "accept") patch.confidence = 0.9;
  if (action === "approve") patch.owner = "Feedback (approved)";
  await updateFragment(uid, id, patch, `review: ${action}`, true);
  return { ok: true };
}

export const versions = fragmentVersions;

// ------------------------------------------------------------------ Step 5
export async function healthView(uid: string) {
  const [mem, cat] = await Promise.all([loadMemory(uid), domainOf(uid).then(loadCatalog)]);
  return { ...(await healthCheck(mem, cat)), model: await modelGaps(uid) };
}

/** Settle a tested conflict from the health tab. Branching also resolves the matching term clash, so it isn't asked twice. */
export async function settleConflict(uid: string, r: ConflictResolution, actor: string) {
  const out = await resolveConflict(uid, r);
  if (r.mode === "branch") {
    const v = await messinessView(uid);
    for (const [k, i] of v.issues.entries()) if (i.check === "term_clash" && !v.resolutions[v.plans[k].key] && sameTerm(i.column ?? "", r.key)) await resolveIssue(uid, v.plans[k].key, "scoped", actor, false);
  }
  return out;
}

export async function resolveConflict(uid: string, r: ConflictResolution) {
  const meta = await getMeta(uid);
  const next = [...meta.resolved_conflicts.filter((x) => x.key !== r.key), r];
  await setResolutions(uid, next);
  if (r.mode === "prefer" && r.prefer) {
    const mem = await loadMemory(uid);
    for (const f of mem.fragments.filter((g) => g.key === r.key && g.id !== r.prefer && g.status === "active")) {
      await updateFragment(uid, f.id, { status: "superseded" }, `conflict resolved in favour of ${r.prefer}`, true);
      await upsertLinks(uid, [{ src: r.prefer, dst: f.id, kind: "supersedes", strength: 0.7 }]);
    }
  }
  return { resolutions: next };
}

export async function unresolveConflict(uid: string, key: string) {
  const meta = await getMeta(uid);
  await setResolutions(uid, meta.resolved_conflicts.filter((x) => x.key !== key));
  return { ok: true };
}

// ------------------------------------------------------------------ Steps 6 & 7
export async function ask(uid: string, question: string, persona: string | null, opts: { useLLM?: boolean } = {}): Promise<Answer & { queryId: number; modelUsed: { id: string; name: string }[] }> {
  const domain = await domainOf(uid);
  const [mem, cat, hits, meta, prof] = await Promise.all([loadMemory(uid), loadCatalog(domain), textSearch(uid, question), getMeta(uid), getProfile(uid)]);
  const pinned = Object.fromEntries((prof?.pinned_definitions ?? []).map((d) => [d.term, d.option]));
  const docsTokens = meta.loaded_docs.reduce((s, d) => s + tokens(safeDoc(domain, d)), 0);
  const a = await answer({ question, memory: mem, catalog: cat, persona, pinned, userId: uid, useLLM: opts.useLLM ?? true, textHits: hits, everythingTokens: docsTokens || undefined });
  const litIds = a.lit.filter((l) => l.glow >= 0.3 || l.front).map((l) => l.id);
  await recordUse(uid, a.used);
  const row = await one<{ id: number }>(
    `INSERT INTO ctx.query_log (workspace_id, question, route, lit, sql, abstained, used, persona) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [uid, question, JSON.stringify(a.route), JSON.stringify(litIds), a.sql, a.status === "abstained", a.used, persona],
  );
  return { ...a, queryId: row!.id, modelUsed: await modelUsed(uid, a.used) };
}

// ------------------------------------------------------------------ Step 8
export async function feedback(uid: string, queryId: number, verdict: "up" | "down", hintText?: string) {
  const log = await one<{ question: string; used: string[]; persona: string | null; sql: string | null }>(
    "SELECT question, used, persona, sql FROM ctx.query_log WHERE id = $1 AND workspace_id = $2",
    [queryId, uid],
  );
  if (!log) throw new Error("query not found");
  await q("UPDATE ctx.query_log SET verdict = $3 WHERE id = $1 AND workspace_id = $2", [queryId, uid, verdict]);
  await q("INSERT INTO feedback (user_id, kind, question, sql, rating, hint, payload) VALUES ($1,'answer',$2,$3,$4,$5,$6)", [
    uid, log.question, log.sql, verdict === "up" ? 1 : -1, hintText ?? null, JSON.stringify({ queryId }),
  ]);
  if (verdict === "up") {
    await adjustLinks(uid, log.used, +0.1);
    const co: Link[] = [];
    for (let i = 0; i < log.used.length; i++) for (let j = i + 1; j < log.used.length; j++) co.push({ src: log.used[i], dst: log.used[j], kind: "co_used", strength: 0.4 });
    if (co.length) await upsertLinks(uid, co);
    return { kind: "strengthened", links: co.length };
  }
  await adjustLinks(uid, log.used, -0.1);
  if (!hintText) return { kind: "weakened" };
  const hint = parseHint(hintText);
  const domain = await domainOf(uid);
  const [mem, cat] = await Promise.all([loadMemory(uid), loadCatalog(domain)]);
  const r = retrieve(log.question, mem, route(log.question, domain));
  const byId = new Map(mem.fragments.map((f) => [f.id, f]));
  const lit = r.lit.map((l) => byId.get(l.id)!).filter((f) => f && f.status === "active");
  const variants = await scoreVariants(buildVariants(log.question, lit, mem, cat, log.persona), hint, cat.schema);
  const proposal = propose(log.question, variants, mem, log.persona, uid, domain);
  return { kind: "proposal", hint, variants: variants.map((v) => ({ ...v, rows: v.rows?.slice(0, 8), rowCount: v.rows?.length ?? 0 })), proposal };
}

export async function approveProposal(uid: string, p: Proposal) {
  if (!p.fragment) throw new Error("nothing to approve");
  const f: Fragment = { ...p.fragment, status: "active", owner: "Feedback (approved)", established: Math.max(p.fragment.established, 0.4) };
  if (p.kind === "update") {
    const existing = (await loadFragments(uid, true)).find((g) => g.id === f.id);
    if (existing) {
      await updateFragment(uid, f.id, { payload: f.payload, lean_text: f.lean_text, original_text: f.original_text, status: "active" }, "feedback update", true);
    } else await upsertFragment(uid, f, p.links);
  } else {
    await upsertFragment(uid, f, p.links);
  }
  const related = (f.payload.related_keys as string[]) ?? [];
  const targets = (await loadFragments(uid)).filter((g) => g.id !== f.id && g.key && related.includes(g.key));
  if (targets.length) await upsertLinks(uid, targets.map((t) => ({ src: f.id, dst: t.id, kind: p.kind === "branch" ? "branch_of" : "derived_from", strength: 0.6 })));
  if (p.kind === "branch" && f.key) {
    const meta = await getMeta(uid);
    if (!meta.resolved_conflicts.some((r) => r.key === f.key)) await setResolutions(uid, [...meta.resolved_conflicts, { key: f.key, mode: "branch", default_scope: null }]);
  }
  await bumpCorrections(uid);
  await proposeFromFeedback(uid, f);
  return { ok: true, id: f.id };
}

export async function recentQueries(uid: string, limit = 20) {
  return q<{ id: number; question: string; abstained: boolean; verdict: string | null; created_at: string }>(
    "SELECT id, question, abstained, verdict, created_at FROM ctx.query_log WHERE workspace_id = $1 ORDER BY id DESC LIMIT $2",
    [uid, limit],
  );
}

/** Accuracy before vs after corrections on this workspace (eval set, execution-based). */
export async function workspaceAccuracy(uid: string) {
  const domain = await domainOf(uid);
  const [mem, cat] = await Promise.all([loadMemory(uid), loadCatalog(domain)]);
  const { judge, summarize } = await import("./eval");
  const res = [];
  for (const qq of loadQuestions(domain)) {
    const a = await answer({ question: qq.question, memory: mem, catalog: cat, execute: false });
    res.push(await judge(qq, { sql: a.status === "answered" ? a.sql : null }));
  }
  const s = summarize(res);
  return { accuracy: s.accuracy, correct: s.answerable_correct, total: s.answerable_total, abstained: s.unanswerable_abstained, wrong: s.questions.filter((r) => r.answerable && !r.correct).map((r) => r.id) };
}

// ------------------------------------------------------------------ Step 9
export async function consolidateWorkspace(uid: string) {
  const fragments = await loadFragments(uid, false);
  const logs = await q<{ used: string[]; verdict: string | null }>("SELECT used, verdict FROM ctx.query_log WHERE workspace_id = $1", [uid]);
  const signals = new Map<string, Signals>();
  for (const f of fragments) {
    signals.set(f.id, {
      correctUses: 0, wrongUses: 0,
      approved: f.owner.includes("approved") || f.owner.startsWith("Team") || f.confidence >= 0.9,
      daysSinceUse: f.last_used_at ? (Date.now() - Date.parse(f.last_used_at)) / 86_400_000 : null,
    });
  }
  for (const l of logs) for (const id of l.used) {
    const s = signals.get(id);
    if (!s) continue;
    if (l.verdict === "up") s.correctUses++;
    else if (l.verdict === "down") s.wrongUses++;
    else s.correctUses += 0.3; // used, not yet verified
  }
  const scored = consolidate(fragments, signals);
  await setStrengths(uid, scored);
  const moved = scored.filter((r) => r.tier !== r.prev).map((r) => ({ id: r.id, from: r.prev, to: r.tier }));
  return { moved, counts: tierCounts(scored.map((r) => r.tier)) };
}

const tierCounts = (tiers: string[]) => {
  const c: Record<string, number> = { front_of_mind: 0, dormant: 0, on_probation: 0, archived: 0 };
  for (const t of tiers) c[t] = (c[t] ?? 0) + 1;
  return c;
};

export async function memoryView(uid: string) {
  const fragments = await loadFragments(uid, false);
  const logs = await q<{ lit: string[] }>("SELECT lit FROM ctx.query_log WHERE workspace_id = $1 ORDER BY id DESC LIMIT 200", [uid]);
  const front = new Set(fragments.filter((f) => f.tier === "front_of_mind").map((f) => f.id));
  const hits = logs.filter((l) => l.lit.some((id) => front.has(id))).length;
  const meta = await getMeta(uid);
  return {
    fragments: fragments.map((f) => ({ id: f.id, title: f.title, type: f.type, section: f.section, established: f.established, fresh: f.fresh, tier: f.tier, use_count: f.use_count, trust: f.trust_grade, source: f.source_id })),
    counts: tierCounts(fragments.map((f) => f.tier)),
    frontOfMindHitRate: logs.length ? Math.round((hits / logs.length) * 1000) / 1000 : null,
    queries: logs.length,
    lastConsolidated: meta.last_consolidated_at,
  };
}

export async function latestLadder(domain = DOMAIN): Promise<LadderResult | null> {
  return (await one<{ result: LadderResult }>("SELECT result FROM ctx.ladder_runs WHERE domain = $1 ORDER BY id DESC LIMIT 1", [domain]))?.result ?? null;
}

export async function recomputeLadder(domain = DOMAIN): Promise<LadderResult> {
  const res = await runLadder(await loadCatalog(domain));
  await q("INSERT INTO ctx.ladder_runs (result, domain) VALUES ($1, $2)", [JSON.stringify(res), domain]);
  return res;
}

/** What the browser needs to talk about the workspace's industry: company, examples, personas, ladder story. */
export async function domainView(uid: string) {
  const domain = await domainOf(uid);
  const m = mod(domain);
  const pack = loadPack(domain);
  return { domain, company: m.company, name: pack.name, ui: m.ui, dip: m.ladder.dip, documents: pack.documents.length, schema: m.schema };
}

const safeDoc = (domain: string, d: string) => {
  try {
    return readDoc(domain, d);
  } catch {
    return "";
  }
};

// ------------------------------------------------------------------ admin
export async function adminOverview() {
  const users = await q(
    `SELECT u.id, u.email, u.name, u.role, u.limit_usd, u.disabled, u.created_at, u.last_seen_at,
            COALESCE(SUM(e.cost_usd), 0) AS spent_usd, COUNT(e.id)::int AS calls,
            COALESCE(SUM(e.input_tokens), 0)::int AS input_tokens, COALESCE(SUM(e.output_tokens), 0)::int AS output_tokens,
            COALESCE(SUM(e.cache_read_tokens), 0)::int AS cache_read_tokens
     FROM users u LEFT JOIN usage_events e ON e.user_id = u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 500`,
  );
  const totals = await one(
    `SELECT COALESCE(SUM(cost_usd), 0) AS cost_usd, COUNT(*)::int AS calls, COALESCE(SUM(cache_read_tokens), 0)::int AS cache_read_tokens,
            COALESCE(SUM(input_tokens), 0)::int AS input_tokens FROM usage_events`,
  );
  const byPurpose = await q("SELECT purpose, model, COUNT(*)::int AS calls, SUM(cost_usd) AS cost_usd FROM usage_events GROUP BY 1, 2 ORDER BY 4 DESC");
  const feedbackRows = await q(
    `SELECT f.id, f.kind, f.question, f.rating, f.hint, f.created_at, u.name FROM feedback f LEFT JOIN users u ON u.id = f.user_id ORDER BY f.id DESC LIMIT 100`,
  );
  const invites = await q("SELECT code, email, used_at, created_at FROM invites ORDER BY created_at DESC LIMIT 100");
  const candidates = await q("SELECT question, source, created_at FROM eval_candidates ORDER BY id DESC LIMIT 100");
  return { users, totals, byPurpose, feedback: feedbackRows, invites, evalCandidates: candidates };
}

export async function setUserLimit(id: string, limit: number | null, disabled?: boolean) {
  await q("UPDATE users SET limit_usd = $2, disabled = COALESCE($3, disabled) WHERE id = $1", [id, limit, disabled ?? null]);
}

export async function appFeedback(uid: string, message: string, page?: string) {
  await q("INSERT INTO feedback (user_id, kind, question, payload) VALUES ($1, 'app', $2, $3)", [uid, message.slice(0, 4000), JSON.stringify({ page })]);
}

export async function usageForUser(uid: string) {
  const { spentUsd, limitUsd } = await import("./usage");
  const [spent, limit] = await Promise.all([spentUsd(uid), limitUsd(uid)]);
  return { spent, limit };
}

export async function overview(uid: string) {
  const domain = await domainOf(uid);
  const [prof, frag, meta, queries, ladder] = await Promise.all([
    getProfile(uid),
    one<{ n: number; pending: number; front: number }>(
      "SELECT COUNT(*) FILTER (WHERE status = 'active')::int n, COUNT(*) FILTER (WHERE status = 'pending')::int pending, COUNT(*) FILTER (WHERE tier = 'front_of_mind' AND status = 'active')::int front FROM ctx.fragments WHERE workspace_id = $1",
      [uid],
    ),
    getMeta(uid),
    one<{ n: number; up: number; down: number }>(
      "SELECT COUNT(*)::int n, COUNT(*) FILTER (WHERE verdict = 'up')::int up, COUNT(*) FILTER (WHERE verdict = 'down')::int down FROM ctx.query_log WHERE workspace_id = $1",
      [uid],
    ),
    latestLadder(domain),
  ]);
  const model = await one<{ approved: number | null; launched: boolean }>(
    "SELECT (SELECT MAX(version) FROM ctx.model_versions v WHERE v.workspace_id = $1 AND v.kind = 'approved')::int AS approved, COALESCE((SELECT launched_at IS NOT NULL FROM ctx.model_meta m WHERE m.workspace_id = $1), false) AS launched",
    [uid],
  );
  return {
    modelApproved: !!model?.approved, modelVersion: model?.approved ?? null, launched: !!model?.launched,
    domain, company: mod(domain).company, hook: mod(domain).ui.hook, ui: mod(domain).ui,
    profile: prof ? { readiness: prof.readiness, personas: prof.personas.length, questions: prof.confirmed_questions.length, pinned: prof.pinned_definitions.length, closing: prof.closing_line } : null,
    fragments: frag?.n ?? 0, pending: frag?.pending ?? 0, frontOfMind: frag?.front ?? 0,
    loadedDocs: meta.loaded_docs.length, resolved: meta.resolved_conflicts.length, corrections: meta.corrections, consolidated: !!meta.last_consolidated_at,
    queries: queries?.n ?? 0, up: queries?.up ?? 0, down: queries?.down ?? 0,
    ladder: ladder ? { first: ladder.rungs[0], last: ladder.rungs[ladder.rungs.length - 1], rungs: ladder.rungs } : null,
  };
}
