/** What the schema alone tells us: tables, columns, and low-cardinality values. */
import { q } from "../db";

export interface Column { table: string; name: string; type: string; values?: string[] }
export interface Catalog { domain: string; schema: string; tables: string[]; columns: Column[]; byTable: Record<string, Column[]> }

/** Postgres schema holding each domain's source data. */
export const SCHEMAS: Record<string, string> = { drilling: "ridgeline", lending: "northstar", sales: "keyline" };
export const schemaOf = (domain: string) => SCHEMAS[domain] ?? "ridgeline";

const catalogCache = new Map<string, Promise<Catalog>>();

export function loadCatalog(domain = "drilling"): Promise<Catalog> {
  if (!catalogCache.has(domain)) {
    const p = build(domain).then(async (cat) => {
      if (cat.tables.length) return cat;
      // No data yet (a fresh database): load the demo data once, then read the schema again.
      const { ensureDomainData } = await import("../sim/seed");
      await ensureDomainData(domain);
      return build(domain);
    });
    // Never keep a failure or an empty schema: the next call tries again.
    catalogCache.set(domain, p.then((cat) => (cat.tables.length || catalogCache.delete(domain), cat), (e) => (catalogCache.delete(domain), Promise.reject(e))));
  }
  return catalogCache.get(domain)!;
}

export function resetCatalog() {
  catalogCache.clear();
}

async function build(domain: string): Promise<Catalog> {
  const schema = schemaOf(domain);
  const cols = await q<{ table_name: string; column_name: string; data_type: string }>(
    `SELECT table_name, column_name, data_type FROM information_schema.columns
     WHERE table_schema = $1 ORDER BY table_name, ordinal_position`,
    [schema],
  );
  const columns: Column[] = [];
  for (const c of cols) {
    const col: Column = { table: c.table_name, name: c.column_name, type: c.data_type };
    if (c.data_type === "text" && !c.column_name.endsWith("_id") && c.column_name !== "description") {
      const vals = await q<{ v: string }>(
        `SELECT DISTINCT "${c.column_name}" AS v FROM ${schema}."${c.table_name}" WHERE "${c.column_name}" IS NOT NULL LIMIT 41`,
      );
      if (vals.length <= 40) col.values = vals.map((r) => r.v).sort();
    }
    columns.push(col);
  }
  const tables = [...new Set(columns.map((c) => c.table))];
  const byTable: Record<string, Column[]> = {};
  for (const c of columns) (byTable[c.table] ??= []).push(c);
  return { domain, schema, tables, columns, byTable };
}

export function schemaDDL(cat: Catalog): string {
  return cat.tables
    .map((t) => `${t}(${cat.byTable[t].map((c) => `${c.name} ${c.type}${c.values ? ` [${c.values.slice(0, 8).join(" | ")}${c.values.length > 8 ? " | …" : ""}]` : ""}`).join(", ")})`)
    .join("\n");
}
