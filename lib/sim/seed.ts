import fs from "node:fs";
import path from "node:path";
import { loadSchema, tablePresent, type Row } from "./load";
import { build, TABLE_COLUMNS, wellPlanDoc, type Frames } from "./generator";
import type { TrapManifest } from "./traps";

export const CONTENT_DIR = path.join(process.cwd(), "content", "domains", "drilling");

/** (Re)create the ridgeline schema with the synthetic source data. */
export async function seedSourceData(opts: { writeDocs?: boolean } = {}): Promise<{ frames: Frames; manifest: TrapManifest }> {
  const { frames, manifest } = build();
  await loadSchema("ridgeline", TABLE_COLUMNS, frames as unknown as Record<string, Row[]>, [
    "sensor_readings (wellbore_id, sensor, snap_ts, snap_key)", "daily_reports (wellbore_id)", "events (rig_id, start_ts)",
  ]);
  if (opts.writeDocs) {
    fs.writeFileSync(path.join(CONTENT_DIR, "docs", "08_well_plan_summaries.md"), wellPlanDoc(frames));
    fs.writeFileSync(path.join(CONTENT_DIR, "trap_manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  }
  return { frames, manifest };
}

export async function sourceDataPresent(): Promise<boolean> {
  return tablePresent("ridgeline", "sensor_readings");
}

/** Seed every domain that has data. Returns row counts per schema.table. */
export async function seedAll(opts: { writeDocs?: boolean } = {}): Promise<Record<string, number>> {
  const { seedLending } = await import("../domains/lending/generator");
  const { seedSales } = await import("../domains/sales/generator");
  const counts: Record<string, number> = {};
  const { frames } = await seedSourceData(opts);
  for (const [t, rows] of Object.entries(frames)) counts[`ridgeline.${t}`] = rows.length;
  Object.assign(counts, await seedLending(opts), await seedSales(opts));
  return counts;
}

export async function allSourceDataPresent(): Promise<boolean> {
  const { DOMAINS } = await import("../domains");
  for (const m of Object.values(DOMAINS)) if (!(await tablePresent(m.schema, m.presentTable))) return false;
  return true;
}

/**
 * Load a domain's demo data if its schema is missing (a fresh database that never ran
 * `npm run db:seed`). One loader at a time across instances, via an advisory lock.
 */
export async function ensureDomainData(domain: string): Promise<boolean> {
  const { mod } = await import("../domains");
  const { pool } = await import("../db");
  const m = mod(domain);
  if (await tablePresent(m.schema, m.presentTable)) return false;
  const c = await pool().connect();
  try {
    await c.query("SELECT pg_advisory_lock(hashtext($1))", [`seed:${m.schema}`]);
    if (await tablePresent(m.schema, m.presentTable)) return false;
    if (m.domain === "lending") await (await import("../domains/lending/generator")).seedLending();
    else if (m.domain === "sales") await (await import("../domains/sales/generator")).seedSales();
    else await seedSourceData();
    return true;
  } finally {
    await c.query("SELECT pg_advisory_unlock(hashtext($1))", [`seed:${m.schema}`]).catch(() => {});
    c.release();
  }
}
