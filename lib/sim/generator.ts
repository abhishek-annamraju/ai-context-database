/**
 * Synthetic data for Ridgeline Energy (drilling operations).
 *
 * A clean simulation of rigs drilling wellbores from 2024-01-01 to the snapshot
 * date, handed to ./traps which plants the eight documented traps
 * (content/domains/drilling/rules.yaml). One fixed seed keeps gold answers stable.
 */
import { Rng, round } from "./rng";
import { applyTraps, type TrapManifest } from "./traps";

export const SEED = 42;
export const START = "2024-01-01";
export const AS_OF = "2024-09-30";
const TOTAL_DAYS = 274; // 2024-01-01 .. 2024-09-30 inclusive

const DAY_MS = 86_400_000;
const startMs = Date.UTC(2024, 0, 1);
export const dateOf = (day: number) => new Date(startMs + day * DAY_MS).toISOString().slice(0, 10);
/** Timestamp `hours` after midnight of day `day`, as 'YYYY-MM-DDTHH:MM:SS'. */
export const tsOf = (day: number, hours: number) =>
  new Date(startMs + day * DAY_MS + Math.round(hours * 3600) * 1000).toISOString().slice(0, 19);

type Country = "USA" | "Canada" | "Norway" | "Argentina";
const COUNTRIES: Record<Country, { fields: string[]; lat: [number, number]; lon: [number, number]; basin: string }> = {
  USA: { fields: ["Eagle North", "Permian West"], lat: [31.0, 33.5], lon: [-104.0, -101.0], basin: "Permian" },
  Canada: { fields: ["Montney South"], lat: [55.0, 57.0], lon: [-121.5, -119.0], basin: "WCSB" },
  Norway: { fields: ["Haltenbanken"], lat: [64.0, 65.5], lon: [6.5, 8.5], basin: "Norwegian Sea" },
  Argentina: { fields: ["Vaca Muerta"], lat: [-38.8, -37.5], lon: [-69.5, -68.0], basin: "Neuquen" },
};

const RIGS: [string, string, string, string, Country][] = [
  ["R-01", "Ridgeline 1", "Apex Drilling", "Land", "USA"],
  ["R-02", "Ridgeline 2", "Apex Drilling", "Land", "USA"],
  ["R-03", "Nordic Star", "Borealis Drilling", "Jack-up", "Norway"],
  ["R-04", "Prairie Hawk", "Titan Rigs", "Land", "Canada"],
  ["R-05", "Prairie Falcon", "Titan Rigs", "Land", "Canada"],
  ["R-06", "Pampa 1", "Meridian Drilling", "Land", "Argentina"],
  ["R-07", "Pampa 2", "Meridian Drilling", "Land", "Argentina"],
  ["R-08", "Ridgeline 8", "Apex Drilling", "Land", "USA"],
  ["R-09", "Desert Fox", "Titan Rigs", "Land", "USA"],
  ["R-10", "Lone Star", "Apex Drilling", "Land", "USA"],
  ["R-11", "Nordic Wind", "Borealis Drilling", "Semi-sub", "Norway"],
  ["R-12", "Pampa 3", "Meridian Drilling", "Land", "Argentina"],
];

const NPT_CATEGORIES: [string, number, number][] = [
  ["Equipment Failure", 0.3, 5.0],
  ["Stuck Pipe", 0.12, 9.0],
  ["Well Control", 0.05, 7.0],
  ["Waiting on Weather", 0.15, 6.0],
  ["Waiting on Materials", 0.18, 4.0],
  ["Planned Maintenance", 0.2, 4.0],
];
const NPT_DESCRIPTIONS: Record<string, string[]> = {
  "Equipment Failure": ["Top drive fault", "Mud pump #2 failure", "Drawworks brake issue", "Iron roughneck hydraulic leak"],
  "Stuck Pipe": ["Differential sticking at casing shoe", "Pack-off while tripping", "Key-seat in build section"],
  "Well Control": ["Kick taken, shut in and circulated out", "Flow check positive, weighted up mud"],
  "Waiting on Weather": ["High winds, crane ops suspended", "Lightning in area", "Heavy snow, road closed"],
  "Waiting on Materials": ["Waiting on casing delivery", "Waiting on cement unit", "Waiting on mud chemicals"],
  "Planned Maintenance": ["Scheduled slip-and-cut", "Planned BOP maintenance", "Scheduled top drive service"],
};
const RESPONSIBLE: [string | null, number][] = [
  ["Contractor", 0.4],
  ["Operator", 0.28],
  ["Service Company", 0.17],
  [null, 0.15],
];
const SERVICE_CONTRACTORS: Record<string, string[]> = {
  Cementing: ["Halvorsen Services", "Granite Cementing"],
  "Wireline Logging": ["Kestrel Wireline", "Summit Logging"],
  "Mud Services": ["Bluewater Fluids", "Halvorsen Services"],
  "Casing Running": ["Granite Cementing", "Summit Logging"],
};
const SENSORS: [string, string, number, number][] = [
  ["hookload", "klbf", 220, 25],
  ["standpipe_pressure", "psi", 3200, 450],
  ["torque", "kft_lbf", 18, 4],
  ["gas", "ppm", 120, 110],
];

export type Row = Record<string, string | number | null>;
export interface Frames {
  rigs: Row[];
  wells: Row[];
  wellbores: Row[];
  daily_reports: Row[];
  events: Row[];
  jobs: Row[];
  bit_runs: Row[];
  sensor_readings: Row[];
  maintenance: Row[];
  well_locations: Row[];
}

export const TABLE_COLUMNS: Record<keyof Frames, [string, string][]> = {
  rigs: [["rig_id", "text PRIMARY KEY"], ["rig_name", "text"], ["contractor", "text"], ["rig_type", "text"], ["country", "text"], ["day_rate_usd", "integer"]],
  wells: [["well_id", "text PRIMARY KEY"], ["well_name", "text"], ["field", "text"], ["country", "text"], ["operator", "text"], ["status", "text"], ["spud_date", "date"], ["current_rig_id", "text"]],
  wellbores: [["wellbore_id", "text PRIMARY KEY"], ["well_id", "text"], ["wellbore_name", "text"], ["wellbore_type", "text"], ["kickoff_md", "double precision"], ["target_depth", "double precision"], ["afe_days", "integer"]],
  daily_reports: [["report_id", "text PRIMARY KEY"], ["rig_id", "text"], ["wellbore_id", "text"], ["report_date", "date"], ["md_start", "double precision"], ["md_end", "double precision"], ["drilling_hours", "double precision"], ["npt_hours", "double precision"], ["status_note", "text"]],
  events: [["event_id", "text PRIMARY KEY"], ["rig_id", "text"], ["wellbore_id", "text"], ["start_ts", "timestamp"], ["end_ts", "timestamp"], ["duration_hr", "double precision"], ["event_type", "text"], ["npt_category", "text"], ["responsible_party", "text"], ["description", "text"]],
  jobs: [["job_id", "text PRIMARY KEY"], ["wellbore_id", "text"], ["contractor", "text"], ["job_type", "text"], ["start_date", "date"], ["end_date", "date"], ["cost_usd", "double precision"], ["mobilisation_usd", "double precision"]],
  bit_runs: [["bit_run_id", "text PRIMARY KEY"], ["wellbore_id", "text"], ["rig_id", "text"], ["bit_number", "integer"], ["bit_type", "text"], ["bit_size_in", "double precision"], ["md_in_ft", "double precision"], ["md_out_ft", "double precision"], ["drilling_hours", "double precision"], ["dull_grade", "text"]],
  sensor_readings: [["wellbore_id", "text"], ["sensor", "text"], ["unit", "text"], ["snap_ts", "timestamp"], ["snap_key", "integer"], ["value", "double precision"]],
  maintenance: [["maint_id", "text PRIMARY KEY"], ["rig_id", "text"], ["equipment", "text"], ["maint_type", "text"], ["start_ts", "timestamp"], ["end_ts", "timestamp"], ["cost_usd", "double precision"]],
  well_locations: [["well_id", "text PRIMARY KEY"], ["latitude", "double precision"], ["longitude", "double precision"], ["basin", "text"], ["surface_elevation_m", "double precision"]],
};

const withId = (rows: Row[], col: string, prefix: string): Row[] =>
  rows.map((r, i) => ({ [col]: `${prefix}${String(i + 1).padStart(6, "0")}`, ...r }));

export function simulate(seed = SEED): Frames {
  const rng = new Rng(seed);
  const wells: Row[] = [], wellbores: Row[] = [], reports: Row[] = [], events: Row[] = [];
  const jobs: Row[] = [], bits: Row[] = [], maint: Row[] = [], locs: Row[] = [];
  let wellSeq = 0;

  const rigs: Row[] = RIGS.map(([id, name, contractor, type, country]) => ({
    rig_id: id, rig_name: name, contractor, rig_type: type, country,
    day_rate_usd: type === "Land" ? rng.int(18, 34) * 1000 : rng.int(180, 320) * 1000,
  }));
  const dayRate = Object.fromEntries(rigs.map((r) => [r.rig_id, r.day_rate_usd as number]));
  const catWeights = NPT_CATEGORIES.map((c, i) => [i, c[1]] as const);

  for (const [rigId, , contractor, rigType, country] of RIGS) {
    const offshore = rigType !== "Land";
    let day = rng.int(0, 20);
    while (day < TOTAL_DAYS - 3) {
      wellSeq++;
      const wellId = `W-${String(wellSeq).padStart(3, "0")}`;
      const field = rng.choice(COUNTRIES[country].fields);
      const spudDay = day;
      const baseTd = offshore ? rng.uniform(11000, 19000) : rng.uniform(9000, 17000);
      const nBores = rng.next() < 0.3 ? 2 : 1;
      let wellLastDay = day;
      for (let b = 0; b < nBores; b++) {
        const wbId = `${wellId}-${b === 0 ? "MB" : "ST1"}`;
        const kickoff = b === 0 ? 0 : round(baseTd * rng.uniform(0.5, 0.7), -1);
        const target = round(baseTd * (b === 0 ? 1 : rng.uniform(0.95, 1.1)), -1);
        const expRop = offshore ? rng.uniform(18, 32) : rng.uniform(22, 40);
        const expDays = (target - kickoff) / (expRop * 13) + 4;
        const afeDays = Math.max(6, Math.round(expDays * rng.uniform(0.85, 1.0)));
        wellbores.push({
          wellbore_id: wbId, well_id: wellId, wellbore_name: `${wellId} ${b === 0 ? "Main Bore" : "Sidetrack 1"}`,
          wellbore_type: b === 0 ? "Main" : "Sidetrack", kickoff_md: kickoff, target_depth: target, afe_days: afeDays,
        });
        let md = kickoff;
        const completionDays = rng.int(3, 8);
        let doneDay: number | null = null;
        let bitNo = 1, bitMdIn = md, bitHours = 0;
        let bitType = rng.next() < 0.7 ? "PDC" : "Roller Cone";
        let bitSize = 12.25;
        while (day < TOTAL_DAYS) {
          // NPT events for this report day (06:00 -> 06:00).
          let nptHours = 0;
          const nEv = rng.poisson(0.55);
          for (let k = 0; k < nEv; k++) {
            let [cat, , meanDur] = NPT_CATEGORIES[rng.weighted(catWeights)];
            if (cat === "Waiting on Weather" && !offshore && rng.next() < 0.5) [cat, meanDur] = ["Equipment Failure", 5];
            let dur = Math.min(14, Math.max(0.5, rng.gamma(2, meanDur / 2)));
            dur = Math.round(dur * 4) / 4;
            if (nptHours + dur > 20) continue;
            const offset = Math.round(rng.uniform(0, 24 - dur) * 4) / 4;
            let resp = cat === "Planned Maintenance" ? "Contractor" : rng.weighted(RESPONSIBLE);
            if (cat === "Waiting on Weather") resp = "Operator";
            events.push({
              rig_id: rigId, wellbore_id: wbId, start_ts: tsOf(day, 6 + offset), end_ts: tsOf(day, 6 + offset + dur),
              duration_hr: dur, event_type: "NPT", npt_category: cat, responsible_party: resp,
              description: rng.choice(NPT_DESCRIPTIONS[cat]),
            });
            nptHours += dur;
          }
          if (rng.next() < 0.06) {
            const h = 6 + rng.int(0, 20);
            events.push({
              rig_id: rigId, wellbore_id: wbId, start_ts: tsOf(day, h), end_ts: tsOf(day, h + 4), duration_hr: 4,
              event_type: "Operation", npt_category: null, responsible_party: "Operator",
              description: rng.choice(["BOP pressure test", "Casing run", "Cement job", "Wireline logging run"]),
            });
          }
          const mdStart = md;
          let drillHours = 0;
          let note: string;
          if (doneDay === null) {
            drillHours = Math.min(24 - nptHours, Math.max(2, rng.normal(14, 3)));
            const depthFactor = 1 - 0.45 * (md / Math.max(target, 1));
            const rop = Math.max(8, expRop * depthFactor * rng.uniform(0.75, 1.25));
            md = Math.min(target, md + drillHours * rop);
            bitHours += drillHours;
            if (md >= target || bitHours > rng.uniform(70, 140)) {
              bits.push({
                wellbore_id: wbId, rig_id: rigId, bit_number: bitNo, bit_type: bitType, bit_size_in: bitSize,
                md_in_ft: round(bitMdIn, 1), md_out_ft: round(md, 1), drilling_hours: round(bitHours, 1),
                dull_grade: `${rng.int(1, 6)}-${rng.int(1, 6)}-${rng.choice(["WT", "BT", "CT", "NO"])}`,
              });
              bitNo++;
              bitMdIn = md;
              bitHours = 0;
              bitType = rng.next() < 0.7 ? "PDC" : "Roller Cone";
              bitSize = md > target * 0.55 ? 8.5 : 12.25;
            }
            if (md >= target) doneDay = day;
            note = "Drilling ahead";
          } else {
            note = rng.choice(["Running casing", "Cementing", "Logging", "Rigging down"]);
          }
          reports.push({
            rig_id: rigId, wellbore_id: wbId, report_date: dateOf(day), md_start: round(mdStart, 1), md_end: round(md, 1),
            drilling_hours: round(drillHours, 2), npt_hours: round(nptHours, 2), status_note: note,
          });
          day++;
          if (doneDay !== null && day - doneDay > completionDays) break;
        }
        wellLastDay = day;
        const wbEnd = reports[reports.length - 1].report_date as string;
        const endDay = (Date.parse(wbEnd) - startMs) / DAY_MS;
        for (const [jobType, cos] of Object.entries(SERVICE_CONTRACTORS)) {
          jobs.push({
            wellbore_id: wbId, contractor: rng.choice(cos), job_type: jobType, start_date: dateOf(endDay - rng.int(1, 6)),
            end_date: wbEnd, cost_usd: round(rng.uniform(60, 420) * 1000, -2), mobilisation_usd: round(rng.uniform(8, 45) * 1000, -2),
          });
        }
        jobs.push({
          wellbore_id: wbId, contractor, job_type: "Drilling Contract", start_date: dateOf(endDay - afeDays), end_date: wbEnd,
          cost_usd: round(dayRate[rigId] * rng.uniform(0.9, 1.4) * afeDays, -2), mobilisation_usd: round(rng.uniform(40, 160) * 1000, -2),
        });
        if (day >= TOTAL_DAYS) break;
      }
      const stillDrilling = day >= TOTAL_DAYS;
      wells.push({
        well_id: wellId, well_name: `${field.split(" ")[0]} ${String(wellSeq).padStart(3, "0")}`, field, country,
        operator: "Ridgeline Energy", status: stillDrilling ? "Drilling" : rng.choice(["Completed", "Completed", "Suspended"]),
        spud_date: dateOf(spudDay), current_rig_id: rigId,
      });
      const c = COUNTRIES[country];
      locs.push({
        well_id: wellId, latitude: round(rng.uniform(...c.lat), 5), longitude: round(rng.uniform(...c.lon), 5), basin: c.basin,
        surface_elevation_m: country === "Norway" ? 0 : round(rng.uniform(0, 1200), 1),
      });
      day = wellLastDay + rng.int(4, 12);
    }
    const nMaint = rng.int(10, 22);
    for (let k = 0; k < nMaint; k++) {
      const startH = rng.uniform(0, (TOTAL_DAYS - 2) * 24);
      const planned = rng.next() < 0.6;
      const dur = planned ? rng.uniform(2, 10) : rng.uniform(3, 30);
      maint.push({
        rig_id: rigId, equipment: rng.choice(["Top Drive", "Mud Pump 1", "Mud Pump 2", "Drawworks", "BOP Stack", "Generator"]),
        maint_type: planned ? "planned" : "corrective", start_ts: tsOf(0, startH), end_ts: tsOf(0, startH + round(dur, 1)),
        cost_usd: round((planned ? rng.uniform(2, 60) : rng.uniform(10, 180)) * 1000, -1),
      });
    }
  }

  // A handful of permitted-but-unspudded wells.
  for (let k = 0; k < 4; k++) {
    wellSeq++;
    const country = rng.choice(Object.keys(COUNTRIES) as Country[]);
    const field = rng.choice(COUNTRIES[country].fields);
    const id = `W-${String(wellSeq).padStart(3, "0")}`;
    wells.push({ well_id: id, well_name: `${field.split(" ")[0]} ${String(wellSeq).padStart(3, "0")}`, field, country,
      operator: "Ridgeline Energy", status: "Planned", spud_date: null, current_rig_id: null });
    const c = COUNTRIES[country];
    locs.push({ well_id: id, latitude: round(rng.uniform(...c.lat), 5), longitude: round(rng.uniform(...c.lon), 5), basin: c.basin, surface_elevation_m: 0 });
  }

  const sensors = simulateSensors(rng, reports);
  const byTs = (a: Row, b: Row) => String(a.start_ts).localeCompare(String(b.start_ts));
  return {
    rigs, wells, wellbores,
    daily_reports: withId(reports, "report_id", "DR"),
    events: withId([...events].sort(byTs), "event_id", "EV"),
    jobs: withId(jobs, "job_id", "JB"),
    bit_runs: withId(bits, "bit_run_id", "BR"),
    sensor_readings: sensors,
    maintenance: withId([...maint].sort(byTs), "maint_id", "MT"),
    well_locations: locs,
  };
}

function simulateSensors(rng: Rng, reports: Row[]): Row[] {
  const spans = new Map<string, [string, string]>();
  for (const r of reports) {
    const s = spans.get(r.wellbore_id as string);
    const d = r.report_date as string;
    spans.set(r.wellbore_id as string, s ? [s[0] < d ? s[0] : d, s[1] > d ? s[1] : d] : [d, d]);
  }
  const rows: Row[] = [];
  for (const [wb, [d0, d1]] of [...spans.entries()].sort()) {
    const day0 = (Date.parse(d0) - startMs) / DAY_MS;
    const n = ((Date.parse(d1) - Date.parse(d0)) / DAY_MS + 1) * 8;
    for (const [sensor, unit, base, noise] of SENSORS) {
      for (let i = 0; i < n; i++) {
        let v = base + (base * 0.25 * i) / Math.max(1, n - 1) + rng.normal(0, noise);
        if (sensor === "gas") v = Math.abs(v);
        const ts = tsOf(day0, 6 + 3 * i);
        rows.push({ wellbore_id: wb, sensor, unit, snap_ts: ts, snap_key: 1, value: round(v, 2) });
        if (rng.next() < 0.04) rows.push({ wellbore_id: wb, sensor, unit, snap_ts: ts, snap_key: 2, value: round(v + rng.normal(0, noise / 2), 2) });
      }
    }
  }
  return rows;
}

export function build(seed = SEED): { frames: Frames; manifest: TrapManifest } {
  const frames = simulate(seed);
  const manifest = applyTraps(frames, seed);
  return { frames, manifest };
}

/** Document 8 is generated from the plan values so it always matches the data. */
export function wellPlanDoc(frames: Frames): string {
  const wellById = new Map(frames.wells.map((w) => [w.well_id, w]));
  const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
  const lines = [
    "# Well Plan Summaries — Ridgeline Energy Drilling Engineering",
    "",
    "Owner: Drilling Engineering (plans team). Issued with each AFE (Authorisation for Expenditure).",
    "",
    "## How to read the plan columns",
    "",
    "- `wellbores.target_depth` is the **planned total depth, measured depth (MD), in feet**, for every rig — including the metric rigs. Plans are always issued in feet.",
    "- `wellbores.afe_days` is the **planned number of days** from first report to rig release for that wellbore. A wellbore is *over plan* when its count of distinct report days exceeds `afe_days`.",
    "- `wellbores.kickoff_md` is the MD (ft) where a sidetrack leaves the main bore; it is 0 for main bores. Footage for a sidetrack is measured from the kickoff point, not from surface.",
    "",
    "## Plan register",
    "",
    "| Wellbore | Well | Field (at plan time) | Type | Planned MD (ft) | Kickoff MD (ft) | AFE days |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const b of frames.wellbores) {
    const w = wellById.get(b.well_id)!;
    lines.push(`| ${b.wellbore_id} | ${w.well_name} | ${w.field} | ${b.wellbore_type} | ${fmt(b.target_depth as number)} | ${fmt(b.kickoff_md as number)} | ${b.afe_days} |`);
  }
  return lines.join("\n") + "\n";
}
