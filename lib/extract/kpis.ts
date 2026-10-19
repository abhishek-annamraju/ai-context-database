/**
 * Step 4 - ten extraction KPIs. Each one is a distinct outcome of tagging and extracting the
 * documents, with its related measures grouped underneath. Pure: computed from the
 * fragments, links, loaded documents and the context database. Data messiness and quality
 * belong to Step 5, not here.
 */
import type { DocMeta } from "../content";
import type { Fragment, Link } from "../engine/types";
import { checkLean } from "../engine/lean";
import { textOf, tokens } from "../engine/types";
import type { ContextModel } from "../model/types";

export interface Kpis {
  documents: { processed: number; byKind: Record<string, number> };
  structured: { tables: number; rows: number; columns: number; records: number; byDoc: { doc: string; tables: number; rows: number }[] };
  fragments: { total: number; byType: Record<string, number> };
  entities: { unique: number; byType: { type: string; count: number; examples: string[] }[] };
  relationships: { total: number; byKind: Record<string, number>; filed: number; toDocuments: number };
  traceability: { total: number; withSource: number; withPassage: number };
  validation: { active: number; pending: number; rejected: number; rate: number };
  rulesMetrics: { rules: number; exceptions: number; learned: number; metrics: number; formulas: number };
  lean: { original: number; lean: number; saved: number; pct: number; accepted: number; of: number };
  questions: { total: number; supported: string[]; lacking: string[] };
}

/** Markdown tables in a text: a header row followed by a |---| separator; data rows until the table ends. */
export function markdownTables(text: string): { rows: number; columns: number }[] {
  const lines = text.split("\n");
  const out: { rows: number; columns: number }[] = [];
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i]) || !/^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) continue;
    const columns = lines[i].split("|").slice(1, -1).length;
    let j = i + 2;
    while (j < lines.length && /^\s*\|.*\|\s*$/.test(lines[j])) j++;
    out.push({ rows: j - i - 2, columns });
    i = j - 1;
  }
  return out;
}

export function extractionKpis(input: {
  fragments: Fragment[];
  links: Link[];
  loaded: DocMeta[];
  docText: (id: string) => string;
  model: ContextModel | null;
  filing: Record<string, { id: string; name: string } | null>;
  questions: string[];
}): Kpis {
  const { links, loaded, docText, model, filing, questions } = input;
  // Extracted knowledge only: the Step 1 profile is stored as fragments too, but it isn't extraction.
  const all = input.fragments.filter((f) => f.source_id !== "intent_profile");
  const kept = all.filter((f) => f.status !== "rejected");
  const count = <T,>(xs: T[], key: (x: T) => string) => xs.reduce<Record<string, number>>((m, x) => ((m[key(x)] = (m[key(x)] ?? 0) + 1), m), {});

  // 1, 2: documents and the structured data inside them
  const byDoc = loaded.map((d) => {
    const t = markdownTables(docText(d.id));
    return { doc: d.title, tables: t.length, rows: t.reduce((a, x) => a + x.rows, 0), columns: t.reduce((a, x) => a + x.columns, 0) };
  });
  const records = loaded.filter((d) => d.kind === "metrics_yaml").reduce((a, d) => a + (docText(d.id).match(/^\s*-\s+name:/gm)?.length ?? 0), 0);

  // 4: entity IDs found in the extracted text, by the context database's ID patterns
  const text = kept.map((f) => f.original_text).join("\n");
  // Only patterns that need a digit identify records; a letters-only pattern (a tag name) would match ordinary words.
  const entities = (model?.items ?? []).filter((i) => i.family === "entity" && typeof i.spec?.id_pattern === "string" && /\\d|\[0-9/.test(String(i.spec.id_pattern)) && i.status !== "deprecated").map((e) => {
    let re: RegExp | null = null;
    try { re = new RegExp(`(?<![A-Za-z0-9-])(?:${e.spec!.id_pattern})(?![A-Za-z0-9])`, "g"); } catch { re = null; }
    const found = re ? [...new Set(text.match(re) ?? [])] : [];
    return { type: e.name, ids: found };
  }).filter((e) => e.ids.length);
  // An ID that matches a more specific pattern (W-012-MB) shouldn't also count under a broader one (W-012).
  const claimed = new Set<string>();
  const byType = entities.sort((a, b) => Math.max(...b.ids.map((x) => x.length)) - Math.max(...a.ids.map((x) => x.length))).map((e) => {
    const ids = e.ids.filter((x) => !claimed.has(x));
    ids.forEach((x) => claimed.add(x));
    return { type: e.type, count: ids.length, examples: ids.slice(0, 4) };
  }).filter((e) => e.count).sort((a, b) => b.count - a.count);

  // 5, 6: relationships and traceability
  const keptIds = new Set(kept.map((f) => f.id));
  const fragLinks = links.filter((l) => keptIds.has(l.src) && keptIds.has(l.dst));
  const filed = kept.filter((f) => filing[f.id]).length;
  const toDocuments = kept.filter((f) => f.source_id).length;

  // 8: rules and metrics
  const metricItems = new Set((model?.items ?? []).filter((i) => i.family === "metric").map((i) => i.id));
  const isMetric = (f: Fragment) => (f.key?.startsWith("metric.") ?? false) || (!!filing[f.id] && metricItems.has(filing[f.id]!.id));
  const hasFormula = (f: Fragment) => ["expression", "formula", "sql"].some((k) => typeof f.payload?.[k] === "string" && String(f.payload[k]).trim() !== "");

  // 9: lean text
  const orig = kept.reduce((a, f) => a + tokens(f.original_text), 0);
  const sent = kept.reduce((a, f) => a + tokens(textOf(f)), 0);

  // 10: a question is supported when an item it needs has extracted knowledge filed under it
  const filedItems = new Set(kept.map((f) => filing[f.id]?.id).filter(Boolean) as string[]);
  const supported = questions.filter((q) => (model?.items ?? []).some((i) => i.usage?.questions?.includes(q) && filedItems.has(i.id)));

  const active = all.filter((f) => f.status === "active").length, pending = all.filter((f) => f.status === "pending").length, rejected = all.filter((f) => f.status === "rejected").length;
  return {
    documents: { processed: loaded.length, byKind: count(loaded, (d) => (d.kind === "metrics_yaml" ? "metrics catalogue" : d.kind)) },
    structured: { tables: byDoc.reduce((a, d) => a + d.tables, 0), rows: byDoc.reduce((a, d) => a + d.rows, 0), columns: byDoc.reduce((a, d) => a + d.columns, 0), records, byDoc: byDoc.filter((d) => d.tables).map(({ doc, tables, rows }) => ({ doc, tables, rows })) },
    fragments: { total: kept.length, byType: count(kept, (f) => f.type) },
    entities: { unique: claimed.size, byType },
    relationships: { total: fragLinks.length + filed + toDocuments, byKind: count(fragLinks, (l) => l.kind), filed, toDocuments },
    traceability: { total: kept.length, withSource: toDocuments, withPassage: kept.filter((f) => f.source_span).length },
    validation: { active, pending, rejected, rate: all.length ? active / all.length : 0 },
    rulesMetrics: { rules: kept.filter((f) => f.type === "rule").length, exceptions: kept.filter((f) => f.type === "exception").length, learned: kept.filter((f) => f.type === "learned_rule").length, metrics: kept.filter(isMetric).length, formulas: kept.filter(hasFormula).length },
    lean: { original: orig, lean: sent, saved: orig - sent, pct: orig ? (orig - sent) / orig : 0, accepted: kept.filter((f) => checkLean(f.original_text, f.lean_text).accepted).length, of: kept.length },
    questions: { total: questions.length, supported, lacking: questions.filter((q) => !supported.includes(q)) },
  };
}
