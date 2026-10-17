/** What the schema alone tells us: tables, columns, and low-cardinality values. */
import { q } from "../db";

export interface Column { table: string; name: string; type: string; values?: string[] }
export interface Catalog { tables: string[]; columns: Column[]; byTable: Record<string, Column[]> }

let catalogCache: Promise<Catalog> | null = null;

export function loadCatalog(): Promise<Catalog> {
  if (!catalogCache) catalogCache = build().catch((e) => ((catalogCache = null), Promise.reject(e)));
  return catalogCache;
}

export function resetCatalog() {
  catalogCache = null;
}

async function build(): Promise<Catalog> {
  const cols = await q<{ table_name: string; column_name: string; data_type: string }>(
    `SELECT table_name, column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'ridgeline' ORDER BY table_name, ordinal_position`,
  );
  const columns: Column[] = [];
  for (const c of cols) {
    const col: Column = { table: c.table_name, name: c.column_name, type: c.data_type };
    if (c.data_type === "text" && !c.column_name.endsWith("_id") && c.column_name !== "description") {
      const vals = await q<{ v: string }>(
        `SELECT DISTINCT "${c.column_name}" AS v FROM ridgeline."${c.table_name}" WHERE "${c.column_name}" IS NOT NULL LIMIT 41`,
      );
      if (vals.length <= 40) col.values = vals.map((r) => r.v).sort();
    }
    columns.push(col);
  }
  const tables = [...new Set(columns.map((c) => c.table))];
  const byTable: Record<string, Column[]> = {};
  for (const c of columns) (byTable[c.table] ??= []).push(c);
  return { tables, columns, byTable };
}

export function schemaDDL(cat: Catalog): string {
  return cat.tables
    .map((t) => `${t}(${cat.byTable[t].map((c) => `${c.name} ${c.type}${c.values ? ` [${c.values.slice(0, 8).join(" | ")}${c.values.length > 8 ? " | …" : ""}]` : ""}`).join(", ")})`)
    .join("\n");
}
