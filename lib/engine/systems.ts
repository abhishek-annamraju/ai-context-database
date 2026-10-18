/**
 * Step 2, by system: where each table and document actually lives (a warehouse, a
 * drilling-report app, a live historian, Google Drive, Slack, S3, your own uploads)
 * and how it's connected. Every entry opens: tables show rows and columns, files show
 * their text, objects in a bucket show the table they hold.
 */
import { q } from "../db";
import type { DomainPack, SourceSystem } from "../content";
import type { Catalog } from "./catalog";

export interface SystemEntry {
  uri: string;
  name: string;
  /** Where it sits inside the system: a folder path, a channel, an object key. */
  path?: string;
  kind: "table" | "document" | "file";
  rows?: number;
  columns?: number;
  size?: string;
  modified?: string;
  live?: boolean;
}
export interface SystemView extends Omit<SourceSystem, "items" | "status"> {
  status: "connected" | "streaming";
  entries: SystemEntry[];
  summary: string;
}
export interface Upload { id: number; name: string; mime: string; size: number; content: string | null; created_at: string }

export const tableUri = (cat: Catalog, table: string) => `postgres://${cat.schema}/${table}`;
const docUri = (pack: DomainPack, id: string) => `file://${pack.documents.find((d) => d.id === id)?.file ?? id}`;
const docTitle = (pack: DomainPack, id: string) => pack.documents.find((d) => d.id === id)?.title ?? id;

/** Packs without a systems list: one warehouse with every table, one drive with every document. */
function defaultSystems(pack: DomainPack, cat: Catalog): SourceSystem[] {
  return [
    { id: "warehouse", name: `${pack.app_name} data warehouse`, vendor: "PostgreSQL", kind: "warehouse", owner: "Data Platform", connector: { type: "jdbc", label: "Read-only database role" }, sync: "Direct queries", items: cat.tables.map((table) => ({ table })) },
    { id: "drive", name: "Shared drive", vendor: "Google Drive", kind: "drive", owner: "Operations", connector: { type: "mcp", label: "Google Drive MCP server" }, sync: "On change", items: pack.documents.map((d) => ({ doc: d.id, path: d.file })) },
  ];
}

export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

export async function tableCounts(cat: Catalog): Promise<Record<string, number>> {
  const rows = await Promise.all(cat.tables.map((t) => q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM ${cat.schema}."${t}"`).then(([r]) => [t, r.n] as const)));
  return Object.fromEntries(rows);
}

export function systemsFor(pack: DomainPack, cat: Catalog, counts: Record<string, number>, uploads: Pick<Upload, "id" | "name" | "size" | "created_at">[]): SystemView[] {
  const systems = pack.systems?.length ? pack.systems : defaultSystems(pack, cat);
  const views: SystemView[] = systems.map(({ items, status, ...s }) => {
    const entries: SystemEntry[] = items.flatMap((it): SystemEntry[] => {
      if (it.table && cat.tables.includes(it.table)) {
        const base = { name: it.table, rows: counts[it.table], columns: cat.byTable[it.table]?.length, live: !!it.latest };
        // An object in a bucket holding a table export: the key is its name.
        if (it.path) return [{ ...base, uri: it.path, name: it.path.split("/").pop()!, path: it.path, kind: "file", size: it.size, modified: it.modified }];
        return [{ ...base, uri: tableUri(cat, it.table), kind: "table" }];
      }
      if (it.doc && pack.documents.some((d) => d.id === it.doc)) return [{ uri: docUri(pack, it.doc), name: docTitle(pack, it.doc), path: it.path, kind: "document", size: it.size, modified: it.modified }];
      return [];
    });
    return { ...s, status: status ?? "connected", entries, summary: summarise(entries) };
  });
  const files: SystemEntry[] = uploads.map((u) => ({ uri: `upload://${u.id}`, name: u.name, kind: "file", size: fmtSize(u.size), modified: String(u.created_at).slice(0, 10) }));
  views.push({ id: "files", name: "Files", vendor: "Your computer", kind: "upload", owner: "You", connector: { type: "upload", label: "Uploaded in the browser" }, sync: "When you upload", status: "connected", entries: files, summary: files.length ? summarise(files) : "No files yet" });
  return views;
}

function summarise(entries: SystemEntry[]): string {
  const tables = entries.filter((e) => e.kind === "table");
  const docs = entries.filter((e) => e.kind === "document");
  const files = entries.filter((e) => e.kind === "file");
  const rows = tables.reduce((s, e) => s + (e.rows ?? 0), 0);
  const parts = [
    tables.length && `${tables.length} ${tables.length === 1 ? "table" : "tables"} · ${rows.toLocaleString("en-US")} rows`,
    docs.length && `${docs.length} ${docs.length === 1 ? "document" : "documents"}`,
    files.length && `${files.length} ${files.length === 1 ? "file" : "files"}`,
  ].filter(Boolean);
  return parts.join(" · ") || "Empty";
}

/** The table an entry reads from, and the column that puts the newest rows first (live feeds). */
export function resolveTable(pack: DomainPack, cat: Catalog, uri: string): { table: string; latest?: string } | null {
  const items = (pack.systems?.length ? pack.systems : defaultSystems(pack, cat)).flatMap((s) => s.items);
  const it = items.find((i) => i.table && (i.path === uri || (!i.path && tableUri(cat, i.table) === uri)));
  if (!it?.table || !cat.tables.includes(it.table)) return null;
  const latest = it.latest && cat.byTable[it.table]?.some((c) => c.name === it.latest) ? it.latest : undefined;
  return { table: it.table, latest };
}

/** A small CSV/TSV reader for uploaded files: quoted fields, commas inside quotes, doubled quotes. */
export function parseDelimited(text: string, sep = text.split("\n")[0].includes("\t") ? "\t" : ","): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), out.push(row), (row = []), (cell = "");
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), out.push(row);
  return out.filter((r) => r.some((x) => x.trim()));
}

const TEXT = /^(text\/|application\/(json|xml|yaml|x-yaml|csv|sql|x-ndjson))/;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|ya?ml|xml|sql|log|ini|toml|las|html?)$/i;
/** Uploads we can show as text. Everything else is kept as a listing with its size and type. */
export const isTextual = (name: string, mime: string) => TEXT.test(mime) || TEXT_EXT.test(name);

export function previewUpload(u: Upload): { columns?: string[]; rows?: unknown[][]; rowCount?: number; text?: string; note?: string } {
  if (u.content === null) return { note: `${u.mime || "This file type"} can't be previewed here. It's stored with its name and size.` };
  if (/\.(csv|tsv)$/i.test(u.name) || /csv|tab-separated/.test(u.mime)) {
    const [head, ...body] = parseDelimited(u.content);
    if (head) return { columns: head, rows: body.slice(0, 50), rowCount: body.length };
  }
  return { text: u.content };
}
