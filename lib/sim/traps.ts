/**
 * Plants the eight documented data traps into a clean simulation (mutates in place).
 * The authoritative description of every trap is content/domains/drilling/rules.yaml.
 */
import type { Frames, Row } from "./generator";
import { Rng, round } from "./rng";

export const FT_PER_M = 3.28084;
export const DUPLICATED_RIG = "R-07";
export const METRIC_RIGS = ["R-03", "R-11"] as const;
export const MOB_INCLUDED_CONTRACTORS = ["Apex Drilling", "Kestrel Wireline"] as const;
export const RENAME = { from: "Eagle North", to: "EN-Block", date: "2024-07-01" };
export const STALE_DAYS = 60;
export const AS_OF = "2024-09-30";

export interface TrapManifest {
  duplicatedRows: number;
  metricRows: number;
  nullResponsible: number;
  invalidatedWellbores: string[];
  correctedWellbores: string[];
  renamedWells: string[];
  mobIncludedRows: number;
  staleDrillingWells: string[];
  eventsBefore0600: number;
}

export function applyTraps(f: Frames, seed: number): TrapManifest {
  const rng = new Rng(seed + 1);

  // 1. R-07's March daily reports were loaded twice (new report_ids, identical content).
  const dup = f.daily_reports.filter((r) => r.rig_id === DUPLICATED_RIG && String(r.report_date).startsWith("2024-03"));
  const start = f.daily_reports.length;
  dup.forEach((r, i) => f.daily_reports.push({ ...r, report_id: `DR${String(start + i + 1).padStart(6, "0")}` }));

  // 2. Two rigs report depths in metres.
  let metricRows = 0;
  for (const r of f.daily_reports) {
    if ((METRIC_RIGS as readonly string[]).includes(r.rig_id as string)) {
      r.md_start = round((r.md_start as number) / FT_PER_M, 1);
      r.md_end = round((r.md_end as number) / FT_PER_M, 1);
      metricRows++;
    }
  }

  // 3. NULL responsible_party means "under review": make sure ~15% of NPT is unassigned.
  const npt = f.events.filter((e) => e.event_type === "NPT");
  const assignable = npt.filter((e) => e.responsible_party !== null && e.npt_category !== "Planned Maintenance" && e.npt_category !== "Waiting on Weather");
  const need = Math.max(0, Math.floor(0.15 * npt.length) - npt.filter((e) => e.responsible_party === null).length);
  for (const e of rng.sample(assignable, need)) e.responsible_party = null;

  // 4. Latest sensor reading = highest (snap_ts, snap_key), even if NULL.
  const wbs = [...new Set(f.sensor_readings.map((r) => r.wellbore_id as string))].sort();
  const picks = rng.sample(wbs, 12);
  const invalidated = picks.slice(0, 6).sort();
  const corrected = picks.slice(6).sort();
  const picked = new Set(picks);
  const lastTs = new Map<string, string>();
  for (const r of f.sensor_readings) {
    const k = `${r.wellbore_id}|${r.sensor}`;
    if (!lastTs.has(k) || String(r.snap_ts) > lastTs.get(k)!) lastTs.set(k, r.snap_ts as string);
  }
  const isLast = (r: Row) => lastTs.get(`${r.wellbore_id}|${r.sensor}`) === r.snap_ts;
  f.sensor_readings = f.sensor_readings.filter((r) => !(picked.has(r.wellbore_id as string) && isLast(r) && (r.snap_key as number) > 1));
  const additions: Row[] = [];
  for (const r of f.sensor_readings) {
    if (picked.has(r.wellbore_id as string) && isLast(r) && r.snap_key === 1) {
      const value = invalidated.includes(r.wellbore_id as string) ? null : round((r.value as number) * rng.uniform(1.15, 1.4), 2);
      additions.push({ ...r, snap_key: 2, value });
    }
  }
  f.sensor_readings.push(...additions);
  f.sensor_readings.sort((a, b) =>
    `${a.wellbore_id}|${a.sensor}|${a.snap_ts}|${a.snap_key}`.localeCompare(`${b.wellbore_id}|${b.sensor}|${b.snap_ts}|${b.snap_key}`),
  );

  // 5. Field renamed mid-year: wells spudded on/after the rename date carry the new name.
  const renamed: string[] = [];
  for (const w of f.wells) {
    if (w.field === RENAME.from && w.spud_date && String(w.spud_date) >= RENAME.date) {
      w.field = RENAME.to;
      w.well_name = String(w.well_name).replace("Eagle", "EN");
      renamed.push(w.well_id as string);
    }
  }

  // 6. cost_usd already includes mobilisation for some contractors.
  let mob = 0;
  for (const j of f.jobs) {
    if ((MOB_INCLUDED_CONTRACTORS as readonly string[]).includes(j.contractor as string)) {
      j.cost_usd = (j.cost_usd as number) + (j.mobilisation_usd as number);
      mob++;
    }
  }

  // 7. Some wells still say 'Drilling' with no report for 60+ days.
  const wellOf = new Map(f.wellbores.map((b) => [b.wellbore_id, b.well_id as string]));
  const lastReport = new Map<string, string>();
  for (const r of f.daily_reports) {
    const w = wellOf.get(r.wellbore_id)!;
    if (!lastReport.has(w) || String(r.report_date) > lastReport.get(w)!) lastReport.set(w, r.report_date as string);
  }
  const cutoff = new Date(Date.parse(AS_OF) - STALE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const candidates = f.wells
    .filter((w) => (w.status === "Completed" || w.status === "Suspended") && lastReport.get(w.well_id as string)! < cutoff)
    .map((w) => w.well_id as string);
  const stale = rng.sample(candidates, 5).sort();
  for (const w of f.wells) if (stale.includes(w.well_id as string)) w.status = "Drilling";

  // 8. Report day 06:00-06:00: nothing to mutate, events are already timed that way.
  const early = f.events.filter((e) => Number(String(e.start_ts).slice(11, 13)) < 6).length;

  return {
    duplicatedRows: dup.length,
    metricRows,
    nullResponsible: f.events.filter((e) => e.event_type === "NPT" && e.responsible_party === null).length,
    invalidatedWellbores: invalidated,
    correctedWellbores: corrected,
    renamedWells: renamed,
    mobIncludedRows: mob,
    staleDrillingWells: stale,
    eventsBefore0600: early,
  };
}
