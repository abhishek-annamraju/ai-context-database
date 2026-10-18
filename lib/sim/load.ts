/** Load generated frames into one Postgres schema (dropped and recreated). Shared by every domain's seed. */
import type { PoolClient } from "pg";
import { pool } from "../db";

export type Row = Record<string, unknown>;
export type TableSpec = Record<string, [string, string][]>;

async function insertRows(c: PoolClient, schema: string, table: string, cols: string[], rows: Row[]) {
  const BATCH = 1000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const params: unknown[] = [];
    const tuples = chunk.map((r) => `(${cols.map((col) => (params.push(r[col] ?? null), `$${params.length}`)).join(",")})`);
    await c.query(`INSERT INTO ${schema}.${table} (${cols.join(",")}) VALUES ${tuples.join(",")}`, params);
  }
}

export async function loadSchema(schema: string, tables: TableSpec, frames: Record<string, Row[]>, indexes: string[] = []) {
  if (!/^[a-z_]+$/.test(schema)) throw new Error("bad schema");
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    await c.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await c.query(`CREATE SCHEMA ${schema}`);
    for (const [table, cols] of Object.entries(tables)) {
      await c.query(`CREATE TABLE ${schema}.${table} (${cols.map(([n, t]) => `${n} ${t}`).join(", ")})`);
      await insertRows(c, schema, table, cols.map(([n]) => n), frames[table]);
    }
    for (const ix of indexes) await c.query(`CREATE INDEX ON ${schema}.${ix}`);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

export async function tablePresent(schema: string, table: string): Promise<boolean> {
  const r = await pool().query("SELECT to_regclass($1) IS NOT NULL AS ok", [`${schema}.${table}`]);
  return r.rows[0].ok;
}
