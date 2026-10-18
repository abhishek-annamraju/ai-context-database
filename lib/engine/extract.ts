/**
 * Step 4 - Context extraction. Documents -> typed fragments + links.
 *
 * Offline: the recognizer library (recognizers.ts). With an API key: Claude extracts
 * fragments against the same concept catalogue, guided by the intent profile; every
 * quote is located in the source and every lean text passes the acceptance check.
 */
import { z } from "zod";
import { loadPack, readDoc, type DocMeta } from "../content";
import { claudeJson, llmAvailable } from "../ai/claude";
import { checkLean, compress } from "./lean";
import { mod } from "../domains";
import { metricsCatalogFragments, type Recognizer } from "./recognizers";
import type { Fragment, FragmentType, Link, LinkKind } from "./types";

export const TRUST_BY_KIND: Record<string, Fragment["trust_grade"]> = {
  standard: "A", manual: "A", guide: "A", plan: "A", glossary: "B", memo: "B", wiki: "C", metrics_yaml: "D",
};
const CONF_BY_KIND: Record<string, number> = {
  standard: 0.95, manual: 0.95, guide: 0.92, plan: 0.92, glossary: 0.9, memo: 0.85, wiki: 0.72, metrics_yaml: 0.45,
};

export interface ExtractOptions {
  domain?: string;
  idPrefix: string;
  priorityTerms?: string[];
  useLLM?: boolean;
  userId?: string | null;
}

export interface Extraction {
  fragments: Fragment[];
  links: Link[];
  leanChecks: Record<string, ReturnType<typeof checkLean>>;
  mode: "offline" | "llm";
}

export function docDate(text: string): string | null {
  return text.match(/(?:Effective|Date|Last reviewed|Exported|Version [\d.]+,)\s*:?\s*(\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
}

function baseFragment(doc: DocMeta, text: string, idPrefix: string, slug: string): Omit<Fragment, "type" | "section" | "subject" | "key" | "title" | "original_text" | "lean_text" | "use_lean" | "payload" | "source_span"> {
  return {
    id: `${idPrefix}:${doc.id}:${slug}`,
    source_id: doc.id,
    owner: doc.owner,
    trust_grade: TRUST_BY_KIND[doc.kind] ?? "C",
    confidence: CONF_BY_KIND[doc.kind] ?? 0.7,
    scope: null,
    valid_from: docDate(text),
    valid_to: null,
    version: 1,
    status: "active",
    established: 0.3,
    fresh: 0.6,
    tier: "on_probation",
    use_count: 0,
    last_used_at: null,
  };
}

function priorityBoost(f: Fragment, terms: string[]) {
  const hay = `${f.title} ${f.original_text}`.toLowerCase();
  if (terms.some((t) => hay.includes(t.toLowerCase()))) f.fresh = Math.min(1, f.fresh + 0.2);
}

export function extractOffline(docIds: string[], opts: ExtractOptions): Extraction {
  const pack = loadPack(opts.domain ?? "drilling");
  const recognizers = mod(pack.domain).recognizers;
  const fragments: Fragment[] = [];
  const leanChecks: Extraction["leanChecks"] = {};
  const triggerMap: Record<string, string[]> = {};
  for (const docId of docIds) {
    const doc = pack.documents.find((d) => d.id === docId);
    if (!doc) continue;
    const text = readDoc(pack.domain, docId);
    if (doc.kind === "metrics_yaml") {
      for (const m of metricsCatalogFragments(text)) {
        const original = text.slice(m.start, m.end).trim();
        const lean = `${m.name} = ${m.expression} (owner ${m.owner}${/table: (\w+)/.test(original) ? `, table ${original.match(/table: (\w+)/)![1]}` : ""})`;
        const lc = checkLean(original, lean);
        const f: Fragment = {
          ...baseFragment(doc, text, opts.idPrefix, `metric.catalog.${m.name}`),
          owner: m.owner, type: "definition", section: "metrics", subject: m.name.replace(/_/g, " "), key: `metric.catalog.${m.name}`,
          title: `Catalogue metric: ${m.name}`, original_text: original, lean_text: lean, use_lean: lc.accepted,
          payload: { expression: m.expression, catalog: true }, source_span: { doc: docId, start: m.start, end: m.end },
        };
        leanChecks[f.id] = lc;
        triggerMap[f.id] = m.name.split("_");
        fragments.push(f);
      }
      continue;
    }
    for (const r of recognizers) {
      const hit = r.find(text);
      if (!hit) continue;
      const original = text.slice(hit.start, hit.end).trim();
      const lean = compress(original);
      const lc = checkLean(original, lean);
      const informal = doc.kind === "wiki";
      const type: FragmentType = informal && r.informalType ? r.informalType : r.type;
      const f: Fragment = {
        ...baseFragment(doc, text, opts.idPrefix, r.key + (hit.scope ? `.${hit.scope}` : "")),
        type, section: r.section, subject: r.subject, key: r.key, title: r.title + (hit.scope ? ` (${scopeLabel(hit.scope)})` : ""),
        original_text: original, lean_text: lean, use_lean: lc.accepted, payload: { ...hit.payload, triggers: r.triggers },
        source_span: { doc: docId, start: hit.start, end: hit.end }, scope: hit.scope ?? null,
      };
      leanChecks[f.id] = lc;
      fragments.push(f);
    }
  }
  for (const f of fragments) {
    if (triggerMap[f.id]) f.payload = { ...f.payload, triggers: triggerMap[f.id] };
    priorityBoost(f, opts.priorityTerms ?? []);
  }
  return { fragments, links: buildLinks(fragments, pack.domain), leanChecks, mode: "offline" };
}

const SCOPE_LABEL: Record<string, string> = { finance: "Finance", ops: "Ops", capital_markets: "Capital Markets", sales: "Sales" };
export const scopeLabel = (s: string) => SCOPE_LABEL[s] ?? s.replace(/_/g, " ");

/** Links from declared relations, conflicting definitions, and restatements of the same concept. */
export function buildLinks(fragments: Fragment[], domain = "drilling"): Link[] {
  const links: Link[] = [];
  const byKey = new Map<string, Fragment[]>();
  for (const f of fragments) if (f.key) byKey.set(f.key, [...(byKey.get(f.key) ?? []), f]);
  const add = (src: string, dst: string, kind: LinkKind, strength = 0.5) => {
    if (src !== dst && !links.some((l) => l.src === src && l.dst === dst && l.kind === kind)) links.push({ src, dst, kind, strength });
  };
  const m = mod(domain);
  const recByKey = new Map<string, Recognizer>(m.recognizers.map((r) => [r.key, r]));
  for (const f of fragments) {
    for (const rel of recByKey.get(f.key ?? "")?.relates ?? []) for (const g of byKey.get(rel.key) ?? []) add(f.id, g.id, rel.kind, 0.6);
  }
  for (const [, fs] of byKey) {
    for (let i = 0; i < fs.length; i++)
      for (let j = i + 1; j < fs.length; j++) {
        const a = fs[i], b = fs[j];
        const differ = JSON.stringify(stripTriggers(a.payload)) !== JSON.stringify(stripTriggers(b.payload));
        if (differ && a.type === "definition" && b.type === "definition") add(a.id, b.id, "conflicts_with", 0.8);
        else add(b.trust_grade <= a.trust_grade ? a.id : b.id, b.trust_grade <= a.trust_grade ? b.id : a.id, "derived_from", 0.5);
      }
  }
  // Catalogue metrics touch the same concept as the manuals: link them so the health check can compare.
  for (const [name, keys] of Object.entries(m.catalogLinks)) {
    const cat = byKey.get(`metric.catalog.${name}`)?.[0];
    if (!cat) continue;
    for (const k of keys) {
      const fs = byKey.get(k) ?? [];
      for (const f of fs.some((g) => g.scope) ? fs : fs.slice(0, 1)) add(cat.id, f.id, "defines", 0.4);
    }
  }
  return links;
}

const stripTriggers = (p: Record<string, unknown>) => {
  const { triggers: _t, ...rest } = p;
  return rest;
};

// --------------------------------------------------------------------------- LLM extraction
const LlmFragment = z.object({
  type: z.enum(["definition", "rule", "mapping", "value_set", "exception", "tribal_fact"]),
  key: z.string().nullable().describe("Concept key from the catalogue when the statement matches one, else null"),
  section: z.string(),
  subject: z.string().describe("Main table or concept"),
  title: z.string(),
  quote: z.string().describe("Exact text copied from the document"),
  lean_text: z.string().describe("Shorter text with exactly the same meaning and no new claims"),
  payload: z.record(z.string(), z.unknown()),
  scope: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  triggers: z.array(z.string()),
});
const LlmExtraction = z.object({ fragments: z.array(LlmFragment) });

export async function extractWithLLM(docIds: string[], opts: ExtractOptions): Promise<Extraction> {
  const pack = loadPack(opts.domain ?? "drilling");
  const m = mod(pack.domain);
  const catalogue = m.recognizers.map((r) => `- ${r.key} (${r.type}): ${r.title}`).join("\n");
  const offline = extractOffline(docIds, opts);
  const fragments: Fragment[] = [];
  const leanChecks: Extraction["leanChecks"] = {};
  for (const docId of docIds) {
    const doc = pack.documents.find((d) => d.id === docId);
    if (!doc) continue;
    const text = readDoc(pack.domain, docId);
    const res = await claudeJson({
      purpose: "extract",
      userId: opts.userId ?? null,
      schema: LlmExtraction,
      system: [
        "You turn business documents into small typed pieces of meaning (fragments) for an analytics context database.",
        "Copy each quote exactly from the document. Use a concept key from the catalogue only when the quote states that concept; payloads for known keys use the same field names as the catalogue examples.",
        `Concept catalogue:\n${catalogue}`,
        `Example payloads: ${m.llm.payloads}`,
      ].join("\n\n"),
      prompt: `Team priorities: ${(opts.priorityTerms ?? []).join(", ") || "none given"}\nDocument "${doc.title}" (owner ${doc.owner}):\n\n${text}`,
    });
    for (const [i, lf] of res.fragments.entries()) {
      const start = text.indexOf(lf.quote);
      if (start < 0) continue; // unverifiable quote: drop
      const lc = checkLean(lf.quote, lf.lean_text);
      const known = offline.fragments.find((o) => o.source_id === docId && o.key === lf.key);
      const f: Fragment = {
        ...baseFragment(doc, text, opts.idPrefix, lf.key ? lf.key + (lf.scope ? `.${lf.scope}` : "") : `llm.${i}`),
        type: lf.type as FragmentType, section: lf.section, subject: lf.subject, key: known ? lf.key : null, title: lf.title,
        original_text: lf.quote, lean_text: lf.lean_text, use_lean: lc.accepted,
        // Machine-usable payloads for known concepts come from the verified offline parse when available.
        payload: { ...(known?.payload ?? lf.payload), triggers: lf.triggers },
        source_span: { doc: docId, start, end: start + lf.quote.length }, scope: lf.scope, confidence: Math.min(lf.confidence, CONF_BY_KIND[doc.kind] ?? 0.8),
      };
      leanChecks[f.id] = lc;
      fragments.push(f);
    }
  }
  // Keep any recognised concept the model missed.
  for (const o of offline.fragments) if (!fragments.some((f) => f.id === o.id)) (fragments.push(o), (leanChecks[o.id] = offline.leanChecks[o.id]));
  return { fragments, links: buildLinks(fragments, pack.domain), leanChecks, mode: "llm" };
}

export async function extract(docIds: string[], opts: ExtractOptions): Promise<Extraction> {
  if (opts.useLLM && llmAvailable()) return extractWithLLM(docIds, opts);
  return extractOffline(docIds, opts);
}
