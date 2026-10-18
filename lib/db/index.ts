import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// Return numbers as numbers and dates as ISO strings so results compare cleanly.
types.setTypeParser(20, (v) => Number(v)); // int8
types.setTypeParser(1700, (v) => Number(v)); // numeric
types.setTypeParser(1082, (v) => v); // date -> 'YYYY-MM-DD'
types.setTypeParser(1114, (v) => v.replace(" ", "T")); // timestamp without tz

declare global {
  // eslint-disable-next-line no-var
  var __ctxPool: Pool | undefined;
}

/** DATABASE_URL, or the names Vercel's Neon / Postgres integrations set. */
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_PRISMA_URL;
  if (!url) throw new Error("DATABASE_URL is not set (also checked POSTGRES_URL, DATABASE_URL_UNPOOLED, POSTGRES_PRISMA_URL)");
  return url;
}

export const hasDatabaseUrl = () => {
  try {
    return !!databaseUrl();
  } catch {
    return false;
  }
};

export function pool(): Pool {
  if (!globalThis.__ctxPool) {
    const url = databaseUrl();
    globalThis.__ctxPool = new Pool({
      connectionString: url,
      max: process.env.VERCEL ? 3 : 10,
      ssl: /sslmode=require|neon\.tech/.test(url) ? { rejectUnauthorized: false } : undefined,
      // Unqualified names mean public, even if a role shares its name with a schema.
      // (Skipped for poolers such as Neon's, which reject startup options.)
      options: /neon\.tech|pooler|pgbouncer/.test(url) ? undefined : "-c search_path=public",
    });

  }
  return globalThis.__ctxPool;
}

export async function q<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(sql, params);
  return res.rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Run read-only SQL against the source data with a statement timeout. Returns rows as arrays. */
export async function runReadOnly(sql: string, timeoutMs = 8000, schema = "ridgeline"): Promise<{ columns: string[]; rows: unknown[][] }> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN READ ONLY");
    await c.query(`SET LOCAL statement_timeout = ${Math.floor(timeoutMs)}`);
    if (!/^[a-z_]+$/.test(schema)) throw new Error("bad schema");
    await c.query(`SET LOCAL search_path = ${schema}`);
    const res = await c.query({ text: sql, rowMode: "array" });
    await c.query("COMMIT");
    return { columns: res.fields.map((f) => f.name), rows: res.rows as unknown[][] };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function closePool() {
  if (globalThis.__ctxPool) {
    await globalThis.__ctxPool.end();
    globalThis.__ctxPool = undefined;
  }
}
