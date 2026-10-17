import fs from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";
import { pool } from "../db";
import { build, TABLE_COLUMNS, wellPlanDoc, type Frames } from "./generator";
import type { TrapManifest } from "./traps";

export const CONTENT_DIR = path.join(process.cwd(), "content", "domains", "drilling");

async function insertRows(c: PoolClient, table: string, cols: string[], rows: Record<string, unknown>[]) {
  const BATCH = 1000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const params: unknown[] = [];
    const tuples = chunk.map((r) => `(${cols.map((col) => (params.push(r[col] ?? null), `$${params.length}`)).join(",")})`);
    await c.query(`INSERT INTO ridgeline.${table} (${cols.join(",")}) VALUES ${tuples.join(",")}`, params);
  }
}

/** (Re)create the ridgeline schema with the synthetic source data. */
export async function seedSourceData(opts: { writeDocs?: boolean } = {}): Promise<{ frames: Frames; manifest: TrapManifest }> {
  const { frames, manifest } = build();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    await c.query("DROP SCHEMA IF EXISTS ridgeline CASCADE");
    await c.query("CREATE SCHEMA ridgeline");
    for (const [table, cols] of Object.entries(TABLE_COLUMNS)) {
      await c.query(`CREATE TABLE ridgeline.${table} (${cols.map(([n, t]) => `${n} ${t}`).join(", ")})`);
      await insertRows(c, table, cols.map(([n]) => n), frames[table as keyof Frames]);
    }
    await c.query("CREATE INDEX ON ridgeline.sensor_readings (wellbore_id, sensor, snap_ts, snap_key)");
    await c.query("CREATE INDEX ON ridgeline.daily_reports (wellbore_id)");
    await c.query("CREATE INDEX ON ridgeline.events (rig_id, start_ts)");
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
  if (opts.writeDocs) {
    fs.writeFileSync(path.join(CONTENT_DIR, "docs", "08_well_plan_summaries.md"), wellPlanDoc(frames));
    fs.writeFileSync(path.join(CONTENT_DIR, "trap_manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  }
  return { frames, manifest };
}

export async function sourceDataPresent(): Promise<boolean> {
  const r = await pool().query("SELECT to_regclass('ridgeline.sensor_readings') IS NOT NULL AS ok");
  return r.rows[0].ok;
}
