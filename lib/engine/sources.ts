/**
 * Step 2 - connect sources and see what's inside.
 *
 * Sources are exposed through a small MCP-style connector: each one is a resource
 * with a URI (postgres://<schema>/<table> or file://<path>) that can be listed and
 * read. Coverage checks which priority terms each source mentions (by synonyms).
 */
import { q } from "../db";
import { loadPack, readDoc, type DomainPack } from "../content";
import type { Catalog } from "./catalog";
import { phraseHits } from "./intent";

export interface Source { uri: string; name: string; kind: "table" | "document" | "wiki" | "metrics_yaml"; owner: string; connector: "mcp"; table?: string; docId?: string }

export function listResources(pack: DomainPack, cat: Catalog): Source[] {
  const out: Source[] = cat.tables.map((t) => ({ uri: `postgres://${cat.schema}/${t}`, name: t, kind: "table" as const, owner: "Data Platform", connector: "mcp" as const, table: t }));
  for (const d of pack.documents) {
    const kind = d.kind === "wiki" ? "wiki" : d.kind === "metrics_yaml" ? "metrics_yaml" : "document";
    out.push({ uri: `file://${d.file}`, name: d.title, kind, owner: d.owner, connector: "mcp", docId: d.id });
  }
  return out;
}

export async function readResource(pack: DomainPack, src: Source, limit = 12, schema = "ridgeline", latest?: string): Promise<{ columns?: string[]; rows?: unknown[][]; text?: string; rowCount?: number }> {
  if (src.kind === "table") {
    // `latest` comes from the domain pack and is checked against the catalogue by the caller.
    const order = latest ? ` ORDER BY "${latest}" DESC` : "";
    const rows = await q(`SELECT * FROM ${schema}."${src.table}"${order} LIMIT ${Math.min(100, Math.max(1, limit))}`);
    const [{ n }] = await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${schema}."${src.table}"`);
    const columns = rows.length ? Object.keys(rows[0]) : [];
    return { columns, rows: rows.map((r) => columns.map((c) => r[c])), rowCount: n };
  }
  return { text: readDoc(pack.domain, src.docId!) };
}

export function searchableText(pack: DomainPack, src: Source, cat: Catalog): string {
  if (src.kind !== "table") return readDoc(pack.domain, src.docId!);
  const cols = cat.byTable[src.table!];
  return [src.table!.replace(/_/g, " "), ...cols.flatMap((c) => [c.name.replace(/_/g, " "), ...(c.values ?? [])])].join("\n");
}

export const termSynonyms = (pack: DomainPack, term: string) => [...(pack.key_terms.find((t) => t.term === term)?.synonyms ?? []), term.toLowerCase()];

export interface Coverage { source: Source; covered: string[]; missing: string[]; pct: number }

export function coverage(pack: DomainPack, cat: Catalog, terms: string[]): { perSource: Coverage[]; uncovered: string[] } {
  const perSource = listResources(pack, cat).map((source) => {
    const text = searchableText(pack, source, cat);
    const covered = terms.filter((t) => phraseHits(text, termSynonyms(pack, t)) > 0);
    return { source, covered, missing: terms.filter((t) => !covered.includes(t)), pct: terms.length ? Math.round((covered.length / terms.length) * 1000) / 1000 : 0 };
  });
  const all = new Set(perSource.flatMap((c) => c.covered));
  return { perSource, uncovered: terms.filter((t) => !all.has(t)) };
}

export function defaultTerms(pack: DomainPack): string[] {
  const order = { high: 0, medium: 1, low: 2 } as const;
  return [...pack.key_terms].sort((a, b) => order[a.priority ?? "low"] - order[b.priority ?? "low"]).map((t) => t.term);
}

export { loadPack };
