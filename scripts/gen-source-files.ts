/**
 * Writes the extra files that sit inside each Step 2 system (channel exports, tag lists,
 * work orders, dbt models, bucket objects, sample uploads...). They are inventory only:
 * browsable, not part of the context documents the ladder and eval use.
 * Deterministic (seeded), and ids match the generated database. Run: npx tsx scripts/gen-source-files.ts
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import * as O from "../lib/files/office";
import { build as buildDrilling } from "../lib/sim/generator";
import { build as buildLending } from "../lib/domains/lending/generator";
import { build as buildSales } from "../lib/domains/sales/generator";

let seed = 20240930;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const num = (a: number, b: number, d = 1) => +(a + rnd() * (b - a)).toFixed(d);
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const day = (offset: number) => new Date(Date.UTC(2024, 8, 30) - offset * 864e5).toISOString().slice(0, 10);
const time = (offset: number, h = int(0, 23), m = int(0, 59)) => `${day(offset)} ${pad(h)}:${pad(m)}`;
const csv = (head: string[], rows: (string | number)[][]) =>
  [head, ...rows].map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",")).join("\n") + "\n";
const rows = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));

type Files = Record<string, string | Buffer>;
const out = (domain: string, files: Files) => {
  const root = path.join("content", "domains", domain, "sources");
  fs.rmSync(root, { recursive: true, force: true });
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, typeof body === "string" ? body.trimStart() : body);
  }
  console.log(domain, Object.keys(files).length, "files");
};
const slack = (channel: string, people: string[], lines: string[]) =>
  `# ${channel} — export, last 7 days\n\n` + lines.map((l, i) => `**${people[i % people.length]}** · ${time(6 - Math.floor((i * 7) / lines.length))}\n${l}\n`).join("\n");

// ------------------------------------------------------------------ drilling
const RIGS = ["R-01", "R-02", "R-03", "R-04", "R-05", "R-06", "R-07", "R-08", "R-09", "R-10", "R-11", "R-12"];
const RIG_NAMES: Record<string, string> = { "R-01": "Ridgeline 1", "R-02": "Ridgeline 2", "R-03": "Nordic Star", "R-04": "Prairie Hawk", "R-05": "Prairie Falcon", "R-06": "Pampa 1", "R-07": "Pampa 2", "R-08": "Ridgeline 8", "R-09": "Desert Fox", "R-10": "Lone Star", "R-11": "Nordic Wind", "R-12": "Pampa 3" };
const WBS = rows(34, (i) => `W-${pad(i + 1, 3)}-MB`);
const EQUIP = ["BOP Stack", "Drawworks", "Generator", "Mud Pump 1", "Mud Pump 2", "Top Drive"];
const CONTRACTORS = ["Apex Drilling", "Borealis Drilling", "Titan Rigs", "Meridian Drilling", "Halden Mud Services", "Corvid Cementing", "Pinnacle Wireline"];
const SENSORS: [string, string, string][] = [["hookload", "klbf", "Hook load"], ["standpipe_pressure", "psi", "Standpipe pressure"], ["torque", "kft_lbf", "Top drive torque"], ["gas", "ppm", "Total gas at shakers"], ["rop", "ft/hr", "Rate of penetration"], ["flow_in", "gpm", "Mud flow in"], ["pit_volume", "bbl", "Active pit volume"]];

const drilling: Files = {
  "dcs/PI tag list.csv": csv(["tag", "description", "unit", "rig_id", "scan_rate_s", "compression", "status"], RIGS.flatMap((r) => SENSORS.map(([s, u, d]) => [`${r}.${s.toUpperCase()}`, `${d} (${RIG_NAMES[r]})`, u, r, s === "gas" ? 5 : 1, s === "pit_volume" ? "0.5%" : "0.2%", r === "R-07" && s === "torque" ? "Bad quality" : "Good"]))),
  "dcs/Alarm journal (last 24h).csv": csv(["time", "rig_id", "tag", "priority", "message", "acknowledged_by"], rows(36, (i) => {
    const r = pick(RIGS), [s] = pick(SENSORS);
    return [time(0, 23 - Math.floor(i * 0.65), 59 - i), r, `${r}.${s.toUpperCase()}`, pick(["High", "Medium", "Low", "High"]), pick([`${s.replace("_", " ")} above high limit`, `${s.replace("_", " ")} rate of change`, "Sensor flatline > 120 s", "Communication lost with PLC", `${s.replace("_", " ")} below low limit`]), pick(["driller", "RTOC", "toolpusher", ""])];
  })),
  "dcs/Interfaces/OPC UA endpoints.md": `# OPC UA endpoints (read-only)\n\n| Rig | Endpoint | Security | Last heartbeat |\n|---|---|---|---|\n${RIGS.map((r, i) => `| ${r} ${RIG_NAMES[r]} | opc.tcp://${r.toLowerCase()}-edge.ridgeline.local:4840 | Basic256Sha256, sign & encrypt | ${time(0, 23, 59 - i)} |`).join("\n")}\n\nThe PI connector polls every second and forwards to PI Data Archive \`RTOC-PI01\`. R-07's torque tag has reported bad quality since the top-drive swap on 14 Sep; RTOC has a ticket open (INC-4471).\n`,
  "sap/Open work orders.csv": csv(["work_order", "rig_id", "equipment", "type", "priority", "created", "planned_start", "status", "est_hours"], rows(42, (i) => [`WO-${400120 + i}`, pick(RIGS), pick(EQUIP), pick(["PM01 Corrective", "PM02 Preventive", "PM03 Inspection"]), pick(["1-Very high", "2-High", "3-Medium", "4-Low"]), day(int(1, 40)), day(int(-14, 3)), pick(["CRTD", "REL", "REL", "TECO", "WAIT-PARTS"]), int(2, 36)])),
  "sap/Equipment register.csv": csv(["equipment_id", "rig_id", "equipment", "manufacturer", "serial", "install_date", "criticality", "next_inspection"], RIGS.flatMap((r) => EQUIP.map((e, j) => [`EQ-${r.slice(2)}${pad(j + 1)}`, r, e, pick(["NOV", "Cameron", "Caterpillar", "Gardner Denver", "Canrig", "Weatherford"]), `SN${int(100000, 999999)}`, day(int(400, 2600)), e === "BOP Stack" ? "A" : pick(["A", "B", "B", "C"]), day(-int(5, 180))]))),
  "gdrive/Engineering/Programs/W-034-MB drilling program.md": `# Drilling program — W-034-MB (Permian West)\n\n**Rig:** R-09 Desert Fox · **Spud target:** ${day(-10)} · **AFE days:** 24\n\n## Casing design\n| Section | Hole size | Casing | Setting depth (ft MD) |\n|---|---|---|---|\n| Surface | 17½" | 13⅜" | 1,250 |\n| Intermediate | 12¼" | 9⅝" | 7,900 |\n| Production | 8½" | 5½" | 18,400 |\n\n## Key risks\n- Lost circulation in the Wolfcamp; keep LCM pills on location.\n- Shallow gas: run the diverter drill before drilling out surface.\n- Torque limits on the 5½" string: stay below 32 kft·lbf.\n\n## Reporting\nDaily reports follow the reporting standard (report day 06:00 to 06:00). NPT is coded with the NPT manual categories.\n`,
  "gdrive/HSE/Weekly HSE report - week 39.md": `# HSE weekly report — week 39\n\n| Rig | Man-hours | Incidents | Near misses | Stop-work calls |\n|---|---|---|---|---|\n${RIGS.map((r) => `| ${r} ${RIG_NAMES[r]} | ${int(2400, 4200).toLocaleString("en-US")} | ${pick([0, 0, 0, 1])} | ${int(0, 4)} | ${int(0, 6)} |`).join("\n")}\n\n**Highlight:** R-03 crew called stop-work on a dropped-object hazard at the monkey board. Good catch, shared fleet-wide.\n\n**Focus next week:** pinch points during pipe handling, BOP function tests on R-06 and R-12.\n`,
  "gdrive/Operations/Rig move checklist.md": `# Rig move checklist\n\n1. Confirm move route permits and escort with logistics (48 h ahead).\n2. Lay down derrick; inspect sheaves and crown block.\n3. Disconnect and tag all electrical; isolate generators.\n4. Drain and clean mud pits; log volumes moved to the next pad.\n5. Inspect and photo-document BOP stack before transport.\n6. Rig-up acceptance: function test BOP, pressure test to 5,000 psi.\n7. Report the move as **Rig Move** time (planned, not NPT) in the daily report.\n`,
  "sharepoint/Finance/AFE budgets 2024.csv": csv(["wellbore_id", "field", "afe_number", "afe_usd", "approved", "approver", "spent_to_date_usd"], WBS.slice(0, 30).map((w, i) => [w, pick(["Permian West", "Eagle North", "Montney South", "Vaca Muerta", "Haltenbanken", "EN-Block"]), `AFE-24-${pad(i + 101, 3)}`, int(42, 95) * 100000, day(int(60, 250)), pick(["CFO", "VP Drilling", "Asset Manager"]), int(20, 110) * 50000])),
  "sharepoint/Procurement/Contractor rate card 2024.csv": csv(["contractor", "service", "unit", "rate_usd", "mobilisation_usd", "valid_from", "valid_to"], CONTRACTORS.flatMap((c) => rows(3, () => [c, pick(["Day rate", "Mud engineering", "Cementing job", "Wireline run", "Directional services", "Standby"]), pick(["day", "job", "run", "day"]), int(8, 42) * 1000, pick([0, 25000, 60000, 120000]), "2024-01-01", "2024-12-31"]))),
  "slack/#rig-ops.md": slack("#rig-ops", ["Marta (Ops Manager)", "Jonas (Toolpusher R-03)", "Priya (Drilling Eng.)", "Luis (Night supervisor)"], [
    "R-07 is back on bottom after the stuck pipe. 14.5 hrs NPT, coded Stuck Pipe, Ops Contractor responsible.",
    "Heads up: R-07 March reports got loaded twice again in the warehouse, please don't trust footage for March until Data Platform dedupes.",
    "Is planned maintenance downtime? Finance keeps asking.",
    "Per the NPT manual, no. Downtime is unplanned only: equipment failure, stuck pipe, well control.",
    "R-04 waiting on weather since 02:00, wind 38 kts. Coding as Waiting on Weather.",
    "W-012-MB TD reached at 17,920 ft MD. That's 5,462 m for the metric folks on R-11.",
    "Reminder: report day is 06:00 to 06:00. The 03:00 kick on R-09 goes on yesterday's report.",
    "Top drive on R-12 swapped, function test passed. Releasing WO-400133.",
  ]),
  "slack/#rtoc-alerts.md": slack("#rtoc-alerts", ["RTOC bot", "Sven (RTOC)", "Ana (Data Platform)"], [
    "⚠️ R-07.TORQUE quality BAD for 120 s. Last good value 18.4 kft·lbf.",
    "Ack. Torque sensor on R-07 still flaky since the swap, use last good value per the sensor guide.",
    "⚠️ R-02.GAS 410 ppm above high limit (400).",
    "Gas on R-02 back to 120 ppm after circulating bottoms up.",
    "Snapshot job late by 6 min, PI archive catching up. No data loss.",
    "⚠️ R-09.STANDPIPE_PRESSURE rate of change alarm.",
  ]),
  "slack/#finance-close.md": slack("#finance-close", ["Kim (Finance)", "Raj (FP&A)", "Marta (Ops Manager)"], [
    "September close: cost per foot excludes mobilisation, as per the Finance memo.",
    "Ops dashboard shows a different cost per foot for W-021-MB. They include mob.",
    "Yes, Ops counts mobilisation for well comparisons. We should label the two.",
    "AFE overruns > 10%: W-005-MB, W-017-MB. Commentary due Thursday.",
  ]),
  "github/README.md": `# bi-metrics\n\nMetric definitions and dbt models behind the BI dashboards.\n\n- \`metrics.yaml\`: metric catalogue (owners, grain, filters)\n- \`models/\`: dbt models over the \`ridgeline\` schema\n- CI runs \`dbt build\` against staging on every PR\n\nOwners: BI team (#bi-help).\n`,
  "github/models/npt_hours_by_rig.sql": `-- NPT hours per rig and report day (report day starts at 06:00)\nselect\n  rig_id,\n  date_trunc('day', start_ts - interval '6 hours')::date as report_day,\n  npt_category,\n  sum(duration_hr) as npt_hours\nfrom {{ source('ridgeline', 'events') }}\nwhere event_type = 'NPT'\ngroup by 1, 2, 3\n`,
  "github/models/cost_per_foot.sql": `-- Finance definition: excludes mobilisation. Ops variant lives in cost_per_foot_ops.sql\nwith cost as (\n  select wellbore_id, sum(cost_usd) as cost_usd\n  from {{ source('ridgeline', 'jobs') }}\n  group by 1\n), footage as (\n  select wellbore_id, max(md_end) - min(md_start) as feet\n  from {{ ref('daily_reports_dedup') }}\n  group by 1\n)\nselect c.wellbore_id, c.cost_usd / nullif(f.feet, 0) as cost_per_foot\nfrom cost c join footage f using (wellbore_id)\n`,
  "github/dbt_project.yml": `name: bi_metrics\nversion: 1.4.0\nprofile: ridgeline\nmodel-paths: [models]\nmodels:\n  bi_metrics:\n    +materialized: view\n    marts:\n      +materialized: table\n`,
  "s3/las/W-012-MB_gamma_resistivity.las": `~VERSION INFORMATION\n VERS.   2.0 : CWLS LOG ASCII STANDARD\n WRAP.   NO  : ONE LINE PER DEPTH STEP\n~WELL INFORMATION\n STRT.FT 12000.0 : START DEPTH\n STOP.FT 12095.0 : STOP DEPTH\n STEP.FT 5.0 : STEP\n NULL.  -999.25 : NULL VALUE\n WELL.  W-012-MB : WELL\n FLD .  Permian West : FIELD\n COMP.  Ridgeline Energy : COMPANY\n~CURVE INFORMATION\n DEPT.FT : Measured depth\n GR  .API : Gamma ray\n RES .OHMM : Deep resistivity\n ROP .FT/HR : Rate of penetration\n~A  DEPT      GR       RES      ROP\n${rows(20, (i) => ` ${(12000 + i * 5).toFixed(1).padStart(8)} ${num(35, 140).toFixed(2).padStart(8)} ${num(2, 60, 2).toFixed(2).padStart(8)} ${num(40, 180).toFixed(1).padStart(8)}`).join("\n")}\n`,
  "s3/mudlogs/W-012-MB_mudlog.csv": csv(["md_ft", "lithology", "total_gas_units", "c1_ppm", "c2_ppm", "mud_weight_ppg", "comments"], rows(30, (i) => [11800 + i * 10, pick(["Shale", "Sandstone", "Limestone", "Shale", "Siltstone"]), num(5, 140), int(800, 9000), int(50, 900), num(9.6, 11.2), i === 17 ? "Connection gas, flow check negative" : ""])),
  "s3/manifests/_SUCCESS_2024-09-30.json": JSON.stringify({ job: "wellview-nightly-export", run_id: "2024-09-30T02:00:14Z", tables: ["daily_reports", "events", "bit_runs"], rows: { daily_reports: 2882, events: 1703, bit_runs: 352 }, status: "SUCCEEDED" }, null, 2),
  "files/R-03 crew handover notes.md": `# Handover — R-03 Nordic Star, ${day(1)} 18:00\n\n- Drilling 8½" section at 14,210 ft MD, ROP 85 ft/hr.\n- Mud pump 2 liner leak, running on pump 1 only. WO-400127 raised.\n- Torque spikes at 13,900 ft, back-reamed, now stable.\n- Next crew: watch pit volume, gas trending up slowly (40 to 65 units).\n`,
  "files/Bit performance comparison.csv": csv(["wellbore_id", "bit_type", "bit_size_in", "footage_ft", "hours", "rop_ft_hr", "dull_grade"], rows(18, () => {
    const ft = int(800, 4200), h = num(12, 70);
    return [pick(WBS), pick(["PDC 5-blade", "PDC 6-blade", "Tricone IADC 517", "Hybrid"]), pick([8.5, 12.25, 17.5]), ft, h, (ft / h).toFixed(1), pick(["1-1-WT-A-X-I-NO-TD", "2-3-CT-S-X-1-BT-PR", "1-2-WT-G-X-I-NO-BHA"])];
  })),
  "files/Questions from the ops review.txt": `Questions from Monday's ops review\n\n1. Why does the fleet downtime number differ between the Ops and Finance decks?\n2. Which wells finished longer than planned (AFE days) this quarter?\n3. How much NPT was Contractor-responsible vs Operator-responsible on R-07?\n4. Can we see cost per foot both with and without mobilisation, side by side?\n`,
};

// ------------------------------------------------------------------ lending
const BRANCHES = ["B-01 Denver Central", "B-02 Boulder", "B-03 Phoenix", "B-04 Tucson", "B-05 Austin", "B-06 Dallas North", "B-07 Lakeside", "B-08 Columbus"];
const LOS = ["LO-101 Ava Diaz", "LO-102 Ben Khan", "LO-103 Carla Brooks", "LO-104 Dev Ito", "LO-105 Elena Patel", "LO-106 Femi Garcia", "LO-107 Grace Nguyen", "LO-108 Hiro Ellis"];
const PRODUCTS = ["Conventional 30", "Conventional 15", "Conventional 30 Fixed", "FHA", "VA", "Jumbo"];
const INVESTORS = ["Fannie Mae", "Freddie Mac", "Atlas Capital", "Pinecrest Funding"];

const lending: Files = {
  "los/Exports/Pipeline snapshot 2024-09-30.csv": csv(["loan_number", "officer", "branch", "product", "channel", "loan_amount", "milestone", "days_in_milestone", "lock_expires"], rows(40, (i) => [`NS-24-${pad(5300 + i, 5)}`, pick(LOS), pick(BRANCHES), pick(PRODUCTS), pick(["Retail", "Broker", "Consumer Direct"]), int(18, 95) * 5000, pick(["Started", "Processing", "Submitted to UW", "Conditional Approval", "Clear to Close", "Docs Out"]), int(0, 21), day(-int(3, 45))])),
  "los/Custom fields.md": `# Encompass custom fields we read\n\n| Field ID | Name | Notes |\n|---|---|---|\n| CX.CHANNEL | Origination channel | "Wholesale" was renamed **Broker** on 2024-04-01; older loans still carry the old value |\n| CX.WITHDRAW.RSN | Withdraw reason | Free text before July, picklist after |\n| CX.LOCK.SEQ | Lock sequence | Relocks create a new sequence; only the latest counts |\n| 1109 | Loan amount | Base loan amount, excludes financed MI |\n`,
  "lockdesk/Rate sheet 2024-09-30 AM.csv": csv(["product", "rate", "lock_days", "price", "llpa_fico_740", "llpa_ltv_80"], PRODUCTS.flatMap((p) => [15, 30, 45, 60].map((d) => [p, num(5.75, 7.25, 3), d, num(98.5, 101.25, 3), num(-0.5, 0.25, 3), num(-0.75, 0, 3)]))),
  "lockdesk/Lock events webhook sample.json": JSON.stringify(rows(5, (i) => ({ event: pick(["lock.created", "lock.extended", "lock.relocked", "lock.expired"]), lock_id: `LK-${88100 + i}`, loan_number: `NS-24-${pad(5300 + int(0, 39), 5)}`, rate: num(6, 7.2, 3), lock_days: pick([30, 45, 60]), occurred_at: `${day(0)}T${pad(int(8, 17))}:${pad(int(0, 59))}:00Z` })), null, 2),
  "ledger/Gain on sale by investor - Sep 2024.csv": csv(["investor", "loans_sold", "upb_usd", "gain_on_sale_usd", "srp_usd", "settlement_date"], INVESTORS.map((inv) => [inv, int(20, 140), int(8, 60) * 1000000, int(120, 900) * 1000, int(40, 300) * 1000, day(int(1, 10))])),
  "ledger/GL account map.csv": csv(["gl_account", "name", "maps_to"], [["40100", "Gain on sale of loans", "fundings.gain_on_sale_usd"], ["40200", "Origination fee income", "fundings.fee_income_usd"], ["60500", "Loan origination costs", "fundings.orig_cost_usd"], ["60510", "Broker compensation", "(not in warehouse)"], ["60520", "Lock extension fees", "(not in warehouse)"]]),
  "crm/Leads by source - Q3.csv": csv(["lead_id", "source", "branch", "assigned_officer", "created", "status", "est_loan_amount"], rows(36, (i) => [`L-${70300 + i}`, pick(["Realtor referral", "Website", "Past client", "Zillow", "Builder partner"]), pick(BRANCHES), pick(LOS), day(int(1, 90)), pick(["New", "Contacted", "Application started", "Lost", "Converted"]), int(20, 90) * 5000])),
  "crm/Realtor partners.csv": csv(["partner", "brokerage", "branch", "referrals_ytd", "funded_ytd", "tier"], rows(20, () => [pick(["Jordan Lee", "Sam Ortiz", "Riley Chen", "Morgan Blake", "Taylor Reed", "Casey Park", "Drew Patel"]), pick(["Summit Realty", "Keystone Homes", "Mesa Brokers", "Lakeside Realty"]), pick(BRANCHES), int(2, 40), int(0, 25), pick(["Gold", "Silver", "Bronze"])])),
  "gdrive/Operations/Turn-time targets.md": `# Turn-time targets (2024)\n\n| Milestone | Target (business days) |\n|---|---|\n| Application → Submitted to UW | 3 |\n| Submitted → Conditional Approval | 2 |\n| Conditions → Clear to Close | 5 |\n| Clear to Close → Funded | 3 |\n\nClocks pause while the borrower owes documents. Measure from the **first** entry into a milestone.\n`,
  "gdrive/Compliance/HMDA reporting notes.md": `# HMDA reporting notes\n\n- Report withdrawn applications with action taken code 4.\n- "Consumer Direct" and "Retail" are both retail channel for HMDA; Broker is reported as the broker's NMLS.\n- Quarterly filing for Q3 is due 2024-11-29. Data Platform owns the LAR extract.\n`,
  "confluence/CAPMKT - Hedging policy.md": `# Hedging policy (summary)\n\n- Hedge locked pipeline daily at 15:00 MT using TBA MBS.\n- Pull-through assumptions by channel: Retail 82%, Broker 74%, Consumer Direct 68%.\n- Expired locks drop from the hedged pipeline the next morning; relocks re-enter with a new sequence.\n`,
  "confluence/CAPMKT - Lock extension fees.md": `# Lock extension fees\n\n| Extension | Fee (bps) |\n|---|---|\n| 7 days | 12.5 |\n| 15 days | 25 |\n| 30 days | 50 |\n\nExtensions over 30 days need Capital Markets approval and count as a relock for reporting.\n`,
  "sharepoint/Finance/Branch P&L - Q3 2024.csv": csv(["branch", "units_funded", "volume_usd", "revenue_usd", "expenses_usd", "contribution_usd"], BRANCHES.map((b) => { const rev = int(600, 2400) * 1000, exp = int(400, 1800) * 1000; return [b, int(40, 220), int(12, 80) * 1000000, rev, exp, rev - exp]; })),
  "sharepoint/Finance/Comp plan - loan officers.md": `# Loan officer comp plan (2024)\n\n- 75 bps of funded volume, paid on **funded** loans only (not locked).\n- Tier bonus at 25+ units per quarter.\n- Broker loans are not commissionable for retail officers.\n`,
  "slack/#lock-desk.md": slack("#lock-desk", ["Nora (Capital Markets)", "Ivan (Lock desk)", "Elena Patel (LO-105)"], [
    "Reminder: pull-through counts the latest lock per loan, not every relock.",
    "NS-24-05318 relocked at 6.625, previous lock expired yesterday.",
    "Do expired locks count against my pull-through?",
    "Only if the loan never relocks and withdraws. Relocked loans use the latest lock.",
    "Rate sheet reprice at 11:40, +0.125 on Jumbo.",
  ]),
  "slack/#ops-pipeline.md": slack("#ops-pipeline", ["Grace Nguyen (LO-107)", "Paul (Ops)", "Dana (Data Platform)"], [
    "Why is Wholesale still showing in the Q1 report?",
    "Old loans keep 'Wholesale'. It's the same channel as Broker since April.",
    "Milestone timestamps were backfilled for August, turn times may look odd for those.",
    "Phoenix has 14 loans stuck in Submitted > 5 days.",
  ]),
  "github/README.md": `# bi-metrics (NorthStar)\n\nMetric definitions and dbt models over the \`northstar\` schema. Owners: BI team.\n`,
  "github/models/pull_through.sql": `-- Pull-through: funded / locked, latest lock per application only\nwith latest_lock as (\n  select distinct on (app_id) app_id, lock_status\n  from {{ source('northstar', 'rate_locks') }}\n  order by app_id, lock_seq desc\n)\nselect a.channel,\n  count(f.app_id)::float / nullif(count(l.app_id), 0) as pull_through\nfrom latest_lock l\njoin {{ source('northstar', 'applications') }} a using (app_id)\nleft join {{ source('northstar', 'fundings') }} f using (app_id)\ngroup by 1\n`,
  "s3/encompass/milestones/2024-09.parquet.schema.json": JSON.stringify({ format: "parquet", rows: 10307, columns: [{ name: "app_id", type: "string" }, { name: "milestone", type: "string" }, { name: "entered_ts", type: "timestamp[us]" }], partition: "month=2024-09" }, null, 2),
  "s3/hmda/LAR extract Q3 2024.csv": csv(["ULI", "action_taken", "loan_type", "loan_amount", "state", "action_date"], rows(25, (i) => [`5493000NSL24Q3${pad(i, 6)}`, pick([1, 1, 1, 3, 4]), pick([1, 2, 3]), int(18, 95) * 5000, pick(["CO", "AZ", "TX", "OH"]), day(int(1, 90))])),
  "files/Phoenix branch review notes.md": `# Phoenix (B-03) review — ${day(3)}\n\n- Pull-through down to 61% in Q3. Mostly expired locks on Broker loans.\n- 14 files stuck in underwriting > 5 days; UW staffing gap until mid-October.\n- Action: Ivan to report expired vs relocked separately.\n`,
  "files/Officer scorecard Sep.csv": csv(["officer", "branch", "apps", "locks", "funded", "pull_through", "avg_turn_days"], LOS.map((o) => { const locks = int(10, 40), funded = Math.min(locks, int(6, 34)); return [o, pick(BRANCHES), int(locks, locks + 15), locks, funded, (funded / locks).toFixed(2), num(18, 42)]; })),
  "files/Questions for the margin meeting.txt": `1. Is margin gain-on-sale only, or gain-on-sale plus fees minus costs?\n2. Which branches beat their production plan in Q3?\n3. What is pull-through by channel if we only count the latest lock?\n`,
};

// ------------------------------------------------------------------ sales
const REPS = ["SR-101 Alex Abara", "SR-102 Bri Frey", "SR-103 Cam Kowal", "SR-104 Dani Price", "SR-105 Eve Eze", "SR-106 Finn Juarez", "SR-107 Gia Oduya", "SR-108 Hal Dahl"];
const ACCOUNTS = ["ACC-0001 Birch Labs", "ACC-0002 Cobalt Systems", "ACC-0003 Delta Foods", "ACC-0004 Ember Retail", "ACC-0005 Fjord Group", "ACC-0006 Granite Logistics", "ACC-0007 Harbor Bank", "ACC-0008 Iris Works"];
const STAGES = ["Discovery", "Evaluation", "Proposal", "Negotiation", "Closed Won", "Closed Lost"];

const sales: Files = {
  "crm/Reports/Open pipeline by rep.csv": csv(["opportunity", "account", "owner", "segment", "stage", "amount_usd", "close_date", "next_step"], rows(40, (i) => [`OPP-${24800 + i}`, pick(ACCOUNTS), pick(REPS), pick(["Enterprise", "Mid-Market", "SMB", "SMB Velocity"]), pick(STAGES.slice(0, 4)), int(8, 240) * 1000, day(-int(5, 120)), pick(["Security review", "Pricing call", "Legal redlines", "Exec sponsor intro", "POC kickoff"])])),
  "crm/Field definitions.md": `# Opportunity fields we sync\n\n| Field | API name | Notes |\n|---|---|---|\n| Amount | Amount | Total including services until 2024-07; ARR only after |\n| Segment | Segment__c | "SMB Velocity" split from SMB in Q2 |\n| Source | LeadSource | Partner-sourced deals tagged **Partner** |\n| Close date | CloseDate | Moves back when deals slip; use stage history for cycle time |\n`,
  "cdc/Change events sample.json": JSON.stringify(rows(5, (i) => ({ entity: "Opportunity", change_type: "UPDATE", record_id: `OPP-${24800 + int(0, 39)}`, changed_fields: ["StageName"], StageName: pick(STAGES), commit_timestamp: `${day(0)}T${pad(int(8, 18))}:${pad(int(0, 59))}:00Z`, sequence: 912300 + i })), null, 2),
  "cdc/Subscriptions.md": `# Pub/Sub subscriptions\n\n| Topic | Subscriber | Replay |\n|---|---|---|\n| /data/OpportunityChangeEvent | keyline-cdc-consumer | 72 h |\n| /data/QuoteChangeEvent | keyline-cdc-consumer | 72 h |\n\nEvents land in \`stage_history\` within ~5 s.\n`,
  "cpq/Price book FY2025.csv": csv(["sku", "product", "edition", "list_price_usd", "billing", "floor_discount_pct"], [["KL-ID-CORE", "Keyline Identity", "Core", 24000, "Annual", 15], ["KL-ID-PRO", "Keyline Identity", "Pro", 48000, "Annual", 20], ["KL-ID-ENT", "Keyline Identity", "Enterprise", 96000, "Annual", 25], ["KL-MFA", "Adaptive MFA", "Add-on", 12000, "Annual", 10], ["KL-GOV", "Governance", "Add-on", 18000, "Annual", 10], ["KL-PS-IMPL", "Implementation", "Services", 15000, "One-time", 30], ["KL-PS-TRAIN", "Training", "Services", 4000, "One-time", 30]]),
  "cpq/Approval matrix.md": `# Discount approval matrix\n\n| Discount | Approver |\n|---|---|\n| ≤ 15% | Rep |\n| 15–25% | Sales manager |\n| 25–35% | RVP + Deal Desk |\n| > 35% | CRO |\n\nOnly the latest **accepted** quote version counts toward bookings.\n`,
  "hris/Org chart - Sales.csv": csv(["employee", "title", "team", "manager", "region", "start_date"], REPS.map((r, i) => [r, i < 4 ? "Strategic AE" : "Enterprise AE", i < 4 ? "Strategic" : "Enterprise", i < 4 ? "Morgan Hale (RVP)" : "Jess Tan (RVP)", pick(["NA East", "NA West", "EMEA"]), day(int(200, 1400))])),
  "hris/Ramp schedule.csv": csv(["month_in_seat", "quota_pct"], [[1, 0], [2, 25], [3, 50], [4, 75], [5, 100], [6, 100]]),
  "gdrive/RevOps/Territory plan FY2025.md": `# Territory plan FY2025\n\n| Territory | Owner | Accounts | Target ARR |\n|---|---|---|---|\n| Strategic NA | SR-101, SR-102 | 40 | $6.0M |\n| Strategic EMEA | SR-103, SR-104 | 35 | $4.8M |\n| Enterprise NA | SR-105, SR-106 | 120 | $5.2M |\n| Enterprise EMEA | SR-107, SR-108 | 110 | $4.1M |\n`,
  "gdrive/Enablement/Win-loss interviews Q3.md": `# Win-loss interviews, Q3\n\n- **Won, Harbor Bank:** strong SSO story, faster security review.\n- **Lost, Delta Foods:** price; competitor bundled MFA for free.\n- **Lost, Ember Retail:** no exec sponsor after reorg.\n- Theme: deals with a POC close 2× more often.\n`,
  "notion/Deal Desk - Non-standard terms.md": `# Non-standard terms\n\n- Multi-year prepay: up to 8% extra discount, needs Finance sign-off.\n- Ramped deals: book the full first-year ARR at signature.\n- Services-only quotes are **not** bookings for comp.\n`,
  "notion/Deal Desk - Quote checklist.md": `# Quote checklist\n\n1. Correct price book (FY2025).\n2. Discount within approval matrix.\n3. Services on a separate line.\n4. Mark previous versions superseded before sending.\n`,
  "sharepoint/Finance/Bookings by month FY2024.csv": csv(["month", "new_logo_arr", "expansion_arr", "renewal_arr", "services_usd"], rows(12, (i) => [`2024-${pad(i + 1)}`, int(300, 1200) * 1000, int(150, 700) * 1000, int(400, 1500) * 1000, int(60, 300) * 1000])),
  "sharepoint/Sales Ops/Commission statements Sep.csv": csv(["rep", "bookings_arr", "quota_attainment_pct", "commission_usd", "accelerator"], REPS.map((r) => { const b = int(80, 900) * 1000; return [r, b, num(40, 140), Math.round(b * 0.09), pick(["", "", "1.5x over 100%"])]; })),
  "slack/#deal-desk.md": slack("#deal-desk", ["Rita (Deal Desk)", "Cam Kowal (SR-103)", "Owen (Finance)"], [
    "Quote Q-5521 v3 accepted, v1 and v2 superseded.",
    "Does services count in my bookings?",
    "Not for comp. Finance books services separately; ARR only.",
    "Granite Logistics asking 32% discount, needs RVP + Deal Desk.",
    "Approved at 28% with a 2-year term.",
  ]),
  "slack/#revops.md": slack("#revops", ["Lena (RevOps)", "Hal Dahl (SR-108)", "Ari (Data Platform)"], [
    "Reminder: SMB Velocity is its own segment since Q2, don't roll it into SMB.",
    "Why did my win rate drop?",
    "We now exclude deals closed lost in Discovery from win rate.",
    "Stage history backfill done for July. Cycle times look right now.",
  ]),
  "github/README.md": `# bi-metrics (Keyline)\n\nMetric definitions and dbt models over the \`keyline\` schema. Owners: BI team.\n`,
  "github/models/bookings.sql": `-- Bookings (Finance): ARR from closed-won deals, latest accepted quote, services excluded\nwith latest_quote as (\n  select distinct on (deal_id) deal_id, net_price_usd\n  from {{ source('keyline', 'quotes') }}\n  where status = 'Accepted'\n  order by deal_id, quote_version desc\n)\nselect date_trunc('month', d.close_date) as month, sum(q.net_price_usd) as bookings\nfrom {{ source('keyline', 'deals') }} d\njoin latest_quote q using (deal_id)\nwhere d.stage = 'Closed Won'\ngroup by 1\n`,
  "s3/salesforce/opportunity_history/2024-09.parquet.schema.json": JSON.stringify({ format: "parquet", rows: 6248, columns: [{ name: "deal_id", type: "string" }, { name: "stage", type: "string" }, { name: "entered_ts", type: "timestamp[us]" }, { name: "step", type: "int32" }] }, null, 2),
  "s3/product/usage_daily_2024-09.csv": csv(["account_id", "date", "active_users", "logins", "mfa_challenges", "sso_apps"], rows(40, () => [pick(ACCOUNTS).slice(0, 8), day(int(0, 29)), int(20, 4000), int(100, 40000), int(0, 9000), int(1, 60)])),
  "files/QBR prep - Harbor Bank.md": `# QBR prep — Harbor Bank (ACC-0007)\n\n- Renewal ${day(-75)}, current ARR $96k (Enterprise).\n- Expansion idea: Governance add-on for 3 subsidiaries.\n- Risk: champion moved teams; new contact in IT security.\n`,
  "files/Forecast call notes.csv": csv(["rep", "commit_usd", "best_case_usd", "biggest_deal", "risk"], REPS.map((r) => [r, int(50, 400) * 1000, int(100, 700) * 1000, pick(ACCOUNTS), pick(["Legal redlines", "Budget freeze", "No exec sponsor", "None"])])),
  "files/Questions from the board deck.txt": `1. Why do Finance bookings and Sales comp bookings differ for Q3?\n2. What is win rate by segment, with SMB Velocity separate?\n3. Which reps are above 100% of quota after ramp?\n`,
};

// ------------------------------------------------------------------ bulk files, from the same seeded data as the database
// Generated rows are loosely typed: every frame is a different table.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = Record<string, any>;
const by = (xs: R[], k: string) => xs.reduce<Record<string, R[]>>((m, x) => ((m[String(x[k])] ??= []).push(x), m), {});
const tableCsv = (xs: R[]) => (xs.length ? csv(Object.keys(xs[0]), xs.map((x) => Object.values(x).map((v) => (v === null || v === undefined ? "" : String(v))))) : "");
const months = ["2024-01", "2024-02", "2024-03", "2024-04", "2024-05", "2024-06", "2024-07", "2024-08", "2024-09"];
const money = (n: unknown) => `$${Math.round(Number(n)).toLocaleString("en-US")}`;
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, "-");

{
  const f = buildDrilling().frames as unknown as Record<string, R[]>;
  const rigName = Object.fromEntries(f.rigs.map((r) => [r.rig_id, r.rig_name]));
  const wellOf = Object.fromEntries(f.wellbores.map((w) => [w.wellbore_id, w.well_id]));
  const wellName = Object.fromEntries(f.wells.map((w) => [w.well_id, `${w.well_name} (${w.field})`]));
  const evByRigDay = by(f.events.map((e) => ({ ...e, day: String(e.start_ts).slice(0, 10) })), "rig_id");
  // Daily drilling reports: the last 7 report days of every rig.
  for (const [rig, reps] of Object.entries(by(f.daily_reports, "rig_id"))) {
    for (const r of [...reps].sort((a, b) => String(b.report_date).localeCompare(String(a.report_date))).slice(0, 7)) {
      const evs = (evByRigDay[rig] ?? []).filter((e) => e.day === r.report_date);
      drilling[`wellview/Daily drilling reports/${rig} ${rigName[rig]}/${r.report_date} ${r.wellbore_id} DDR.md`] =
        `# Daily drilling report ${r.report_id}\n\n| | |\n|---|---|\n| Rig | ${rig} ${rigName[rig]} |\n| Wellbore | ${r.wellbore_id} · ${wellName[wellOf[String(r.wellbore_id)]] ?? ""} |\n| Report day | ${r.report_date} 06:00 → next day 06:00 |\n| Depth | ${Number(r.md_start).toLocaleString("en-US")} → ${Number(r.md_end).toLocaleString("en-US")} ft MD (${(Number(r.md_end) - Number(r.md_start)).toLocaleString("en-US")} ft) |\n| Drilling hours | ${r.drilling_hours} |\n| NPT hours | ${r.npt_hours} |\n| Status | ${r.status_note} |\n\n## Events\n${evs.length ? evs.map((e) => `- ${String(e.start_ts).slice(11, 16)}–${String(e.end_ts).slice(11, 16)} **${e.event_type}${e.npt_category ? ` · ${e.npt_category}` : ""}** (${e.duration_hr} h, ${e.responsible_party ?? "n/a"}): ${e.description}`).join("\n") : "- No events logged."}\n\nSigned: night and day toolpushers, ${rigName[rig]}.\n`;
    }
  }
  // Data dictionary for every warehouse table.
  for (const [t, rowsOf] of Object.entries(f)) {
    const cols = Object.keys(rowsOf[0] ?? {});
    drilling[`warehouse/Data dictionary/${t}.md`] = `# ${t}\n\n${rowsOf.length.toLocaleString("en-US")} rows. Owner: Data Platform. Loaded nightly from ${t === "sensor_readings" ? "the PI historian" : ["daily_reports", "events", "bit_runs"].includes(t) ? "WellView" : t === "maintenance" ? "SAP PM" : "the warehouse sources"}.\n\n| Column | Example |\n|---|---|\n${cols.map((c) => `| ${c} | ${String(rowsOf[0][c] ?? "")} |`).join("\n")}\n`;
  }
  Object.assign(drilling, {
    "warehouse/Views/v_active_wells.sql": "create view v_active_wells as\nselect w.*, r.rig_name from ridgeline.wells w\nleft join ridgeline.rigs r on r.rig_id = w.current_rig_id\nwhere w.status = 'Drilling';\n",
    "warehouse/Views/v_daily_reports_dedup.sql": "-- R-07 March reports were loaded twice; keep one per (rig, report day)\ncreate view v_daily_reports_dedup as\nselect distinct on (rig_id, report_date) * from ridgeline.daily_reports\norder by rig_id, report_date, report_id;\n",
    "warehouse/Views/v_npt_unplanned.sql": "create view v_npt_unplanned as\nselect * from ridgeline.events\nwhere event_type = 'NPT' and npt_category in ('Equipment Failure', 'Stuck Pipe', 'Well Control');\n",
    "warehouse/README.md": "# Ridgeline data warehouse\n\nRead-only role `ctx_reader`. Schemas: `ridgeline` (operations). Refresh: nightly 03:00 after the WellView and SAP loads; sensor snapshots every 15 minutes.\n",
  });
  // Per-rig alarm journals and maintenance work orders; per-wellbore sensor trends.
  const maintByRig = by(f.maintenance, "rig_id");
  for (const rig of Object.keys(rigName)) {
    drilling[`dcs/Alarm journals/${rig} ${rigName[rig]}.csv`] = csv(["time", "tag", "priority", "message", "acknowledged_by"], rows(int(15, 40), (i) => {
      const [sn] = pick(SENSORS);
      return [time(Math.floor(i / 8), 23 - (i % 8) * 3, 59 - i), `${rig}.${sn.toUpperCase()}`, pick(["High", "Medium", "Low"]), pick([`${sn.replace("_", " ")} above high limit`, `${sn.replace("_", " ")} rate of change`, "Sensor flatline > 120 s", `${sn.replace("_", " ")} below low limit`]), pick(["driller", "RTOC", "toolpusher", ""])];
    }));
    drilling[`sap/Work orders/${rig} ${rigName[rig]}.csv`] = csv(["work_order", "equipment", "type", "start", "end", "cost_usd", "status"], (maintByRig[rig] ?? []).map((m, i) => [`WO-${rig.slice(2)}${pad(i + 1, 4)}`, String(m.equipment), String(m.maint_type), String(m.start_ts), String(m.end_ts), String(m.cost_usd), "TECO"]));
  }
  const trend = by(f.sensor_readings, "wellbore_id");
  for (const [wb, rs] of Object.entries(trend).slice(0, 16)) {
    const last = [...rs].sort((a, b) => String(b.snap_ts).localeCompare(String(a.snap_ts))).slice(0, 96);
    drilling[`dcs/Trends/${wb} last snapshots.csv`] = tableCsv(last.map(({ wellbore_id, ...x }) => x));
  }
  // Bucket: monthly exports and one LAS log per main bore.
  const drByMonth = by(f.daily_reports.map((r) => ({ ...r, m: String(r.report_date).slice(0, 7) })), "m");
  const evByMonth = by(f.events.map((r) => ({ ...r, m: String(r.start_ts).slice(0, 7) })), "m");
  for (const m of months) {
    drilling[`s3/exports/daily_reports/${m}.csv`] = tableCsv((drByMonth[m] ?? []).map(({ m: _, ...x }) => x));
    drilling[`s3/exports/events/${m}.csv`] = tableCsv((evByMonth[m] ?? []).map(({ m: _, day: __, ...x }) => x));
  }
  for (const w of f.wellbores.filter((x) => x.wellbore_type === "Main").slice(0, 40)) {
    const top = Math.max(0, Number(w.target_depth) - 500);
    drilling[`s3/las/${w.wellbore_id}.las`] = `~VERSION INFORMATION\n VERS. 2.0 : CWLS LOG ASCII STANDARD\n~WELL INFORMATION\n STRT.FT ${top.toFixed(1)} : START DEPTH\n STOP.FT ${(top + 475).toFixed(1)} : STOP DEPTH\n STEP.FT 25.0 : STEP\n NULL. -999.25 : NULL VALUE\n WELL. ${w.wellbore_id} : WELL\n FLD . ${wellName[String(w.well_id)] ?? ""} : FIELD\n~CURVE INFORMATION\n DEPT.FT : Measured depth\n GR  .API : Gamma ray\n RES .OHMM : Deep resistivity\n~A  DEPT      GR       RES\n${rows(20, (i) => ` ${(top + i * 25).toFixed(1).padStart(8)} ${num(35, 140).toFixed(2).padStart(8)} ${num(2, 60).toFixed(2).padStart(8)}`).join("\n")}\n`;
  }
  // Drive: a program for every well being drilled, weekly HSE reports.
  for (const w of f.wells.filter((x) => x.status === "Drilling" || x.status === "Planned")) {
    const wbs = f.wellbores.filter((b) => b.well_id === w.well_id);
    drilling[`gdrive/Engineering/Programs/${w.well_id} ${w.well_name} drilling program.md`] = `# Drilling program — ${w.well_name} (${w.field}, ${w.country})\n\n**Status:** ${w.status} · **Rig:** ${w.current_rig_id} ${rigName[String(w.current_rig_id)] ?? ""} · **Spud:** ${w.spud_date}\n\n| Wellbore | Type | Kick-off (ft MD) | Target depth (ft MD) | AFE days |\n|---|---|---|---|---|\n${wbs.map((b) => `| ${b.wellbore_id} | ${b.wellbore_type} | ${b.kickoff_md} | ${b.target_depth} | ${b.afe_days} |`).join("\n")}\n\nRisks: ${pick(["lost circulation", "shallow gas", "wellbore instability", "high torque in the lateral"])}; ${pick(["H2S contingency", "kick tolerance below 50 bbl", "tight hole at the build section"])}.\n`;
  }
  for (let wk = 26; wk <= 39; wk++) drilling[`gdrive/HSE/Weekly HSE report - week ${wk}.md`] = `# HSE weekly report — week ${wk}\n\n| Rig | Man-hours | Incidents | Near misses | Stop-work calls |\n|---|---|---|---|---|\n${Object.keys(rigName).map((r) => `| ${r} ${rigName[r]} | ${int(2400, 4200).toLocaleString("en-US")} | ${pick([0, 0, 0, 1])} | ${int(0, 4)} | ${int(0, 6)} |`).join("\n")}\n`;
  // Slack: one channel per rig, built from its NPT events.
  for (const [rig, evs] of Object.entries(by(f.events.filter((e) => e.event_type === "NPT"), "rig_id"))) {
    drilling[`slack/Rig channels/#rig-${String(rigName[rig]).toLowerCase().replace(/\s+/g, "-")}.md`] = `# #rig-${String(rigName[rig]).toLowerCase().replace(/\s+/g, "-")} — export\n\n` + evs.slice(-14).map((e) => `**${pick(["Toolpusher", "Company man", "Driller", "RTOC"])}** · ${String(e.start_ts).replace("T", " ").slice(0, 16)}\n${e.description}. ${e.duration_hr} h, coded ${e.npt_category} (${e.responsible_party}).\n`).join("\n");
  }
  // SharePoint: monthly job cost reports.
  const jobsByMonth = by(f.jobs.map((j) => ({ ...j, m: String(j.start_date).slice(0, 7) })), "m");
  for (const m of months) drilling[`sharepoint/Finance/Monthly job costs/${m}.csv`] = tableCsv((jobsByMonth[m] ?? []).map(({ m: _, ...x }) => x));
}

{
  const f = buildLending().frames as unknown as Record<string, R[]>;
  const officer = Object.fromEntries(f.loan_officers.map((o) => [o.officer_id, o]));
  const branch = Object.fromEntries(f.branches.map((b) => [b.branch_id, b]));
  const locks = by(f.rate_locks, "app_id"), miles = by(f.milestones, "app_id"), funds = Object.fromEntries(f.fundings.map((x) => [x.app_id, x]));
  for (const a of [...f.applications].sort((x, y) => String(y.app_date).localeCompare(String(x.app_date))).slice(0, 70)) {
    const fu = funds[String(a.app_id)];
    lending[`los/Loan files/${a.app_id} ${a.product}.md`] = `# Loan file ${a.app_id}\n\n| | |\n|---|---|\n| Borrower | ${a.borrower_ref} |\n| Officer | ${a.officer_id} ${officer[String(a.officer_id)]?.officer_name ?? ""} |\n| Branch | ${a.branch_id} ${branch[String(a.branch_id)]?.branch_name ?? ""} |\n| Channel / product | ${a.channel} · ${a.product} |\n| Amount | ${money(a.loan_amount)} · FICO ${a.fico} · LTV ${a.ltv}% |\n| Applied | ${a.app_date} |\n| Status | ${a.status}${a.withdraw_reason ? ` (${a.withdraw_reason})` : ""} |\n\n## Milestones\n${(miles[String(a.app_id)] ?? []).map((m) => `- ${String(m.entered_ts).replace("T", " ")} · ${m.milestone}`).join("\n") || "- none"}\n\n## Rate locks\n${(locks[String(a.app_id)] ?? []).map((l) => `- #${l.lock_seq} ${l.lock_date}: ${l.rate}% for ${l.lock_days} days, ${l.lock_status}`).join("\n") || "- not locked"}\n\n## Funding\n${fu ? `Funded ${fu.funded_date} for ${money(fu.funded_amount)}, sold to ${fu.investor}.` : "Not funded."}\n`;
  }
  const appByMonth = by(f.applications.map((a) => ({ ...a, m: String(a.app_date).slice(0, 7) })), "m");
  const fundByMonth = by(f.fundings.map((a) => ({ ...a, m: String(a.funded_date).slice(0, 7) })), "m");
  const lockByMonth = by(f.rate_locks.map((a) => ({ ...a, m: String(a.lock_date).slice(0, 7) })), "m");
  for (const m of months) {
    lending[`los/Pipeline snapshots/${m}.csv`] = tableCsv((appByMonth[m] ?? []).map(({ m: _, ...x }) => x));
    lending[`ledger/Funding reports/${m}.csv`] = tableCsv((fundByMonth[m] ?? []).map(({ m: _, ...x }) => x));
    lending[`s3/encompass/applications/${m}.csv`] = tableCsv((appByMonth[m] ?? []).map(({ m: _, borrower_ref, ...x }) => x));
    lending[`lockdesk/Lock activity/${m}.csv`] = tableCsv((lockByMonth[m] ?? []).map(({ m: _, ...x }) => x));
  }
  for (let i = 0; i < 22; i++) {
    const d = day(i);
    if ([0, 6].includes(new Date(d).getUTCDay())) continue;
    lending[`lockdesk/Rate sheets/${d} AM.csv`] = csv(["product", "lock_days", "rate", "price"], PRODUCTS.flatMap((p) => [15, 30, 45, 60].map((ld) => [p, ld, num(5.75, 7.25, 3), num(98.5, 101.25, 3)])));
  }
  for (const o of f.loan_officers) {
    const apps = f.applications.filter((a) => a.officer_id === o.officer_id);
    const funded = apps.filter((a) => funds[String(a.app_id)]);
    lending[`crm/Loan officers/${o.officer_id} ${o.officer_name}.md`] = `# ${o.officer_name} (${o.officer_id})\n\nBranch ${o.branch_id} ${branch[String(o.branch_id)]?.branch_name ?? ""} · hired ${o.hire_date} · ${o.status}\n\n- Applications: ${apps.length}\n- Funded: ${funded.length} (${money(funded.reduce((s2, a) => s2 + Number(a.loan_amount), 0))})\n- Top product: ${Object.entries(by(apps, "product")).sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? "n/a"}\n- Realtor partners: ${int(2, 14)}\n`;
  }
  for (const b of f.branches) {
    lending[`crm/Branches/${b.branch_id} ${b.branch_name}.md`] = `# ${b.branch_name} (${b.branch_id})\n\nRegion ${b.region} · opened ${b.opened_date} · target ${b.target_units} units/month\n\nOfficers: ${f.loan_officers.filter((o) => o.branch_id === b.branch_id).map((o) => `${o.officer_name} (${o.status})`).join(", ")}\n`;
    lending[`slack/Branch channels/#branch-${String(b.branch_name).toLowerCase().replace(/\s+/g, "-")}.md`] = slack(`#branch-${String(b.branch_name).toLowerCase().replace(/\s+/g, "-")}`, f.loan_officers.filter((o) => o.branch_id === b.branch_id).map((o) => String(o.officer_name)).concat("Branch manager"), rows(8, () => pick(["Two files cleared to close today 🎉", "Appraisal came in low on the Jumbo, re-pricing.", "Who has capacity for a VA refi?", "Lock expiring Friday, need conditions back.", "Realtor event Thursday, bring rate sheets.", "UW asked for two more bank statements.", "Broker file withdrawn: borrower went with a credit union.", "Pull-through meeting moved to 3pm."])));
  }
}

{
  const f = buildSales().frames as unknown as Record<string, R[]>;
  const rep = Object.fromEntries(f.reps.map((r) => [r.rep_id, r]));
  const dealsByAcct = by(f.deals, "account_id");
  const quotesByDeal = by(f.quotes, "deal_id");
  for (const a of [...f.accounts].sort((x, y) => (dealsByAcct[String(y.account_id)]?.length ?? 0) - (dealsByAcct[String(x.account_id)]?.length ?? 0)).slice(0, 60)) {
    const ds = dealsByAcct[String(a.account_id)] ?? [];
    sales[`crm/Account plans/${a.account_id} ${safe(String(a.account_name))}.md`] = `# Account plan — ${a.account_name}\n\n${a.industry} · ${a.region} · customer since ${a.created_date}\n\n| Deal | Type | Stage | Amount | Owner | Close |\n|---|---|---|---|---|---|\n${ds.map((d) => `| ${d.deal_id} | ${d.deal_type} | ${d.stage} | ${money(d.amount_usd)} | ${rep[String(d.rep_id)]?.rep_name ?? d.rep_id} | ${d.close_date} |`).join("\n")}\n\nNext steps: ${pick(["exec sponsor intro", "security review", "renewal pricing", "expansion to subsidiaries"])}.\n`;
  }
  const dealsByMonth = by(f.deals.map((d) => ({ ...d, m: String(d.created_date).slice(0, 7) })), "m");
  const quotesByMonth = by(f.quotes.map((d) => ({ ...d, m: String(d.issued_date).slice(0, 7) })), "m");
  for (const m of months) {
    sales[`crm/Pipeline snapshots/${m}.csv`] = tableCsv((dealsByMonth[m] ?? []).map(({ m: _, ...x }) => x));
    sales[`s3/salesforce/deals/${m}.csv`] = tableCsv((dealsByMonth[m] ?? []).map(({ m: _, ...x }) => x));
    sales[`cpq/Quote register/${m}.csv`] = tableCsv((quotesByMonth[m] ?? []).map(({ m: _, ...x }) => x));
    const won = (dealsByMonth[m] ?? []).filter((d) => d.stage === "Closed Won");
    sales[`sharepoint/Finance/Bookings/${m}.csv`] = csv(["deal_id", "account_id", "rep_id", "deal_type", "arr_usd", "services_usd"], won.map((d) => [String(d.deal_id), String(d.account_id), String(d.rep_id), String(d.deal_type), Number(d.amount_usd) - Number(d.services_usd ?? 0), Number(d.services_usd ?? 0)]));
  }
  const shByDay = by(f.stage_history.map((h) => ({ ...h, d: String(h.entered_ts).slice(0, 10) })), "d");
  for (const d of Object.keys(shByDay).sort().slice(-20)) sales[`cdc/Change logs/${d}.json`] = JSON.stringify(shByDay[d].map((h) => ({ entity: "Opportunity", record_id: h.deal_id, StageName: h.stage, commit_timestamp: h.entered_ts, step: h.step })), null, 2);
  for (const q of [...f.quotes].sort((a, b) => String(b.issued_date).localeCompare(String(a.issued_date))).slice(0, 40)) {
    const d = f.deals.find((x) => x.deal_id === q.deal_id);
    sales[`cpq/Quotes/${q.quote_id} v${q.quote_version}.md`] = `# Quote ${q.quote_id} (version ${q.quote_version})\n\nDeal ${q.deal_id} · ${d?.account_id ?? ""} · issued ${q.issued_date} · **${q.status}**\n\n| Line | Amount |\n|---|---|\n| Subscription (net) | ${money(q.net_price_usd)} |\n| Discount | ${q.discount_pct}% |\n| Services | ${money(d?.services_usd ?? 0)} |\n\nOther versions: ${(quotesByDeal[String(q.deal_id)] ?? []).map((x) => `v${x.quote_version} ${x.status}`).join(", ")}\n`;
  }
  for (const r of f.reps) {
    const ds = f.deals.filter((d) => d.rep_id === r.rep_id);
    const won = ds.filter((d) => d.stage === "Closed Won");
    sales[`hris/Reps/${r.rep_id} ${r.rep_name}.md`] = `# ${r.rep_name} (${r.rep_id})\n\n${r.team} · ${r.region} · hired ${r.hire_date} · quota ${money(r.annual_quota_usd)}\n\n- Deals: ${ds.length} · won ${won.length}\n- Won ARR: ${money(won.reduce((s2, d) => s2 + Number(d.amount_usd), 0))}\n`;
  }
  for (const team of ["Strategic", "Enterprise", "Mid-Market", "SMB"]) sales[`slack/Team channels/#team-${team.toLowerCase()}.md`] = slack(`#team-${team.toLowerCase()}`, f.reps.filter((r) => r.team === team).map((r) => String(r.rep_name)), rows(10, () => pick(["Closed Granite renewal 🎉", "Need a pricing exception, 30% on a 3-year deal.", "Security questionnaire due Friday.", "Forecast call moved to Tuesday.", "Champion left the account, re-mapping.", "POC kicked off with 40 users.", "Legal redlines back, two open points.", "Pipeline review: 3 deals slipping to next quarter."])));
}

// ------------------------------------------------------------------ thinner places: team files, wikis, repos, drives
const weekly = (files: Files, folder: string, title: string, people: string[], topics: string[], actions: string[]) => {
  for (let w = 0; w < 14; w++) {
    const d = day(w * 7 + 1);
    files[`${folder}/${d} ${title}.md`] = `# ${title} — ${d}\n\nAttendees: ${people.join(", ")}\n\n## Discussed\n${rows(3, () => `- ${pick(topics)}`).join("\n")}\n\n## Actions\n${rows(3, () => `- [ ] ${pick(actions)} (${pick(people)})`).join("\n")}\n`;
  }
};
const models = (files: Files, schema: string, list: [string, string][]) => { for (const [n, sql] of list) files[`github/models/${n}.sql`] = `-- ${n.replace(/_/g, " ")}\n${sql.replace(/SRC/g, `{{ source('${schema}', `).replace(/END/g, " ) }}")}\n`; };

weekly(drilling, "files/Meeting notes", "Ops review", ["Marta (Ops)", "Priya (Drilling Eng.)", "Kim (Finance)", "Sven (RTOC)"],
  ["R-07 stuck pipe and the March duplicate reports", "Downtime definition for the board deck", "Cost per foot with and without mobilisation", "Wells running longer than AFE days", "Sensor quality on R-07 torque", "Metric rigs R-11 and R-03 reporting in metres"],
  ["Dedupe R-07 March reports", "Label Finance vs Ops cost per foot", "Send AFE overrun commentary", "Fix R-07 torque sensor", "Convert metric depths before comparing"]);
for (let i = 1; i <= 6; i++) drilling[`files/Analyses/NPT by contractor - pass ${i}.csv`] = csv(["contractor", "npt_hours", "events", "share_pct"], CONTRACTORS.slice(0, 5).map((c) => [c, num(20, 400), int(4, 60), num(5, 40)]));
models(drilling, "ridgeline", [["bit_performance", "select wellbore_id, bit_type, sum(md_out_ft - md_in_ft) / nullif(sum(drilling_hours), 0) as rop\nfrom SRC'bit_runs'END group by 1, 2"], ["days_vs_afe", "select b.wellbore_id, count(distinct r.report_date) as days, b.afe_days\nfrom SRC'wellbores'END b join SRC'daily_reports'END r using (wellbore_id) group by 1, 3"], ["maintenance_cost_by_rig", "select rig_id, sum(cost_usd) as cost_usd from SRC'maintenance'END group by 1"]]);

weekly(lending, "files/Meeting notes", "Pipeline huddle", ["Nora (Capital Markets)", "Paul (Ops)", "Elena Patel (LO-105)", "Dana (Data Platform)"],
  ["Pull-through counting only the latest lock", "Wholesale renamed to Broker in April", "Phoenix underwriting backlog", "Margin: gain on sale vs all-in", "Branch B-07 and B-08 loan amounts in thousands", "Officers below the monthly minimum"],
  ["Report expired vs relocked separately", "Map Wholesale to Broker in the dashboard", "Hire a contract underwriter", "Agree on one margin definition", "Fix the B-07/B-08 unit issue"]);
for (let i = 1; i <= 6; i++) lending[`files/Analyses/Pull-through by channel v${i}.csv`] = csv(["channel", "locks", "funded", "pull_through"], ["Retail", "Broker", "Consumer Direct"].map((c) => { const l = int(200, 900), fu = int(Math.floor(l * 0.55), Math.floor(l * 0.85)); return [c, l, fu, (fu / l).toFixed(3)]; }));
for (const m of months) lending[`gdrive/Retail/Branch reviews/${m} branch review.md`] = `# Branch review — ${m}\n\n| Branch | Apps | Funded | Pull-through | Notes |\n|---|---|---|---|---|\n${BRANCHES.map((b) => `| ${b} | ${int(20, 90)} | ${int(10, 60)} | ${num(0.55, 0.85, 2)} | ${pick(["on plan", "UW backlog", "new LO ramping", "strong realtor month", "lock expirations"])} |`).join("\n")}\n`;
for (const q of ["Q1", "Q2", "Q3"]) lending[`sharepoint/Finance/Branch P&L/${q} 2024.csv`] = csv(["branch", "units_funded", "revenue_usd", "expenses_usd"], BRANCHES.map((b) => [b, int(40, 220), int(600, 2400) * 1000, int(400, 1800) * 1000]));
for (const [t, body] of [["Pricing exceptions", "Exceptions above 25 bps need the Capital Markets lead. Log every exception with the loan number."], ["Relock policy", "A relock after expiry takes the worse of the original and current price. Relocks get a new sequence number."], ["Investor delivery", "Fannie and Freddie deliveries settle on the 12th and 18th. Private investors (Atlas, Pinecrest) report all-in pricing."], ["Pipeline hedge report", "Run daily at 15:00 MT. Uses the latest lock per loan and channel pull-through factors."], ["Lock desk hours", "08:00 to 17:00 MT. Locks requested after 16:30 price the next morning."]] as const) lending[`confluence/CAPMKT - ${t}.md`] = `# ${t}\n\n${body}\n`;
models(lending, "northstar", [["turn_times", "select app_id, min(entered_ts) filter (where milestone = 'Application') as applied,\n  min(entered_ts) filter (where milestone = 'Funded') as funded\nfrom SRC'milestones'END group by 1"], ["margin_all_in", "select app_id, gain_on_sale_usd + fee_income_usd - orig_cost_usd as margin\nfrom SRC'fundings'END"], ["officer_production", "select officer_id, count(*) as apps from SRC'applications'END group by 1"]]);

weekly(sales, "files/Meeting notes", "Forecast call", ["Lena (RevOps)", "Morgan Hale (RVP)", "Owen (Finance)", "Rita (Deal Desk)"],
  ["Finance vs comp bookings for Q3", "SMB Velocity as its own segment", "Deals stuck in Negotiation > 90 days", "Win rate excluding Discovery losses", "Fiscal year starting in February", "Reps SR-129..132 entering amounts in thousands"],
  ["Publish both bookings numbers side by side", "Split SMB Velocity in the dashboard", "Clean up stale deals", "Restate win rate", "Fix amount units for four reps"]);
for (let i = 1; i <= 6; i++) sales[`files/Analyses/Win rate by segment v${i}.csv`] = csv(["segment", "won", "lost", "win_rate"], ["Enterprise", "Mid-Market", "SMB", "SMB Velocity"].map((sg) => { const w = int(20, 120), l = int(30, 200); return [sg, w, l, (w / (w + l)).toFixed(3)]; }));
for (const q of ["Q1", "Q2", "Q3"]) for (const team of ["Strategic", "Enterprise", "Mid-Market", "SMB"]) sales[`gdrive/RevOps/QBRs/${q} ${team} QBR.md`] = `# ${q} QBR — ${team}\n\n- Bookings: ${money(int(400, 3000) * 1000)} (${num(70, 130)}% of plan)\n- Win rate: ${num(18, 42)}%\n- Biggest win: ${pick(ACCOUNTS)}\n- Risks: ${pick(["two renewals at risk", "pipeline coverage below 3x", "long security reviews", "pricing pressure"])}\n`;
for (const [t, body] of [["Multi-year deals", "Book first-year ARR only. Prepay discounts need Finance."], ["Partner-sourced deals", "Tag LeadSource = Partner. Partner deals pay 10% referral, not counted in rep bookings until signed."], ["Renewals", "Renewals are booked at the uplifted ARR; flat renewals still count as bookings for Finance, not for comp."], ["Quote versions", "Only the latest accepted version counts. Supersede older versions before sending a new one."]] as const) sales[`notion/Deal Desk - ${t}.md`] = `# ${t}\n\n${body}\n`;
models(sales, "keyline", [["win_rate", "select segment, count(*) filter (where stage = 'Closed Won')::float / nullif(count(*) filter (where stage in ('Closed Won', 'Closed Lost')), 0) as win_rate\nfrom SRC'deals'END group by 1"], ["cycle_time", "select deal_id, max(entered_ts) - min(entered_ts) as cycle from SRC'stage_history'END group by 1"], ["quota_attainment", "select rep_id, annual_quota_usd from SRC'reps'END"]]);

// ------------------------------------------------------------------ other formats: PDF, Word, Excel, PowerPoint, PNG
const titleOf = (md: string, fallback: string) => md.match(/^#\s+(.*)/m)?.[1].replace(/\*\*/g, "") ?? fallback;
const asPdf = (md: string, fallback: string) => O.pdf(titleOf(md, fallback), O.mdBlocks(md).filter((b, i) => !(i === 0 && "h" in b)));
const asDocx = (md: string, fallback: string) => O.docx(titleOf(md, fallback), O.mdBlocks(md).filter((b, i) => !(i === 0 && "h" in b)));
function asSlides(md: string, fallback: string): O.Slide[] {
  const slides: O.Slide[] = [];
  for (const b of O.mdBlocks(md)) {
    if ("h" in b) slides.push({ title: b.text, bullets: [] });
    else {
      const cur = slides.at(-1) ?? (slides.push({ title: fallback, bullets: [] }), slides[0]);
      if ("table" in b) cur.bullets.push(...b.table.slice(1, 7).map((r) => r.filter(Boolean).join(" · ")));
      else cur.bullets.push("li" in b ? b.li : b.p);
    }
  }
  return slides.map((x) => ({ ...x, bullets: x.bullets.slice(0, 7) }));
}
const sheetFromCsv = (name: string, text: string): O.Sheet => {
  const [head = [], ...body] = text.trim().split("\n").map((l) => l.split(","));
  return { name, rows: [head, ...body.map((r) => r.map((v) => (v !== "" && !Number.isNaN(Number(v)) && !/^0\d/.test(v) ? Number(v) : v)))] };
};
const pending: Promise<void>[] = [];
function chart(files: Files, rel: string, title: string, data: [string, number][], color: string) {
  const W = 960, H = 540, max = Math.max(...data.map((d) => d[1]), 1), bw = (W - 140) / data.length;
  const bars = data.map(([l, v], i) => {
    const h = ((H - 170) * v) / max, x = 90 + i * bw, y = H - 80 - h;
    return `<rect x="${x + 6}" y="${y}" width="${bw - 12}" height="${h}" rx="6" fill="${color}"/><text x="${x + bw / 2}" y="${H - 52}" font-size="15" text-anchor="middle" fill="#171A35">${l}</text><text x="${x + bw / 2}" y="${y - 8}" font-size="14" text-anchor="middle" fill="#64708B">${Math.round(v).toLocaleString("en-US")}</text>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Arial, Helvetica, sans-serif"><rect width="100%" height="100%" fill="#F8FAFF"/><text x="40" y="54" font-size="28" font-weight="700" fill="#171A35">${title}</text><line x1="80" y1="${H - 80}" x2="${W - 40}" y2="${H - 80}" stroke="#C9D2E3" stroke-width="2"/>${bars}</svg>`;
  pending.push(sharp(Buffer.from(svg)).png().toBuffer().then((b) => void (files[rel] = b)));
}
const pickKeys = (files: Files, re: RegExp, n = Infinity) => Object.keys(files).filter((k) => re.test(k) && typeof files[k] === "string").slice(0, n);

{
  const f = buildDrilling().frames as unknown as Record<string, R[]>;
  // Morning reports as PDFs: the last three report days of every rig.
  for (const k of pickKeys(drilling, /^wellview\/Daily drilling reports\/.*DDR\.md$/)) {
    const day3 = /\/(\d{4}-\d{2}-\d{2}) /.exec(k)?.[1] ?? "";
    if (day3 >= "2024-09-28") drilling[k.replace("Daily drilling reports", "Morning reports (PDF)").replace(/\.md$/, ".pdf")] = asPdf(drilling[k] as string, "Daily drilling report");
  }
  for (const k of pickKeys(drilling, /^gdrive\/HSE\/.*\.md$/)) drilling[k.replace(/\.md$/, ".pdf")] = asPdf(drilling[k] as string, "HSE report");
  for (const k of pickKeys(drilling, /^gdrive\/Engineering\/Programs\/.*\.md$/)) drilling[k.replace(/\.md$/, ".docx")] = asDocx(drilling[k] as string, "Drilling program");
  drilling["gdrive/Operations/Rig move checklist.docx"] = asDocx(drilling["gdrive/Operations/Rig move checklist.md"] as string, "Rig move checklist");
  drilling["sap/Work orders 2024.xlsx"] = O.xlsx(pickKeys(drilling, /^sap\/Work orders\/.*\.csv$/).map((k) => sheetFromCsv(k.split("/").pop()!.slice(0, 4), drilling[k] as string)));
  drilling["dcs/Alarm summary.xlsx"] = O.xlsx(pickKeys(drilling, /^dcs\/Alarm journals\/.*\.csv$/).map((k) => sheetFromCsv(k.split("/").pop()!.slice(0, 4), drilling[k] as string)));
  drilling["sharepoint/Finance/Monthly job costs 2024.xlsx"] = O.xlsx(pickKeys(drilling, /^sharepoint\/Finance\/Monthly job costs\/.*\.csv$/).map((k) => sheetFromCsv(k.split("/").pop()!.replace(".csv", ""), drilling[k] as string)));
  drilling["sharepoint/Finance/AFE tracker 2024.xlsx"] = O.xlsx([sheetFromCsv("AFE", drilling["sharepoint/Finance/AFE budgets 2024.csv"] as string), sheetFromCsv("Rate card", drilling["sharepoint/Procurement/Contractor rate card 2024.csv"] as string)]);
  for (const j of f.jobs.slice(-14)) drilling[`sharepoint/Procurement/Invoices/INV-${String(j.job_id).slice(-5)} ${j.contractor}.pdf`] = O.pdf(`Invoice INV-${String(j.job_id).slice(-5)}`, O.mdBlocks(`**${j.contractor}** · billed to Ridgeline Energy\n\n| Item | Amount |\n|---|---|\n| ${j.job_type} on ${j.wellbore_id} (${j.start_date} to ${j.end_date}) | ${money(j.cost_usd)} |\n| Mobilisation | ${money(j.mobilisation_usd)} |\n| Total | ${money(Number(j.cost_usd) + Number(j.mobilisation_usd))} |\n\nPayment terms: net 45. PO ${int(450000, 459999)}.`));
  for (const k of pickKeys(drilling, /^files\/Meeting notes\/.*\.md$/, 6)) drilling[k.replace(/\.md$/, ".docx")] = asDocx(drilling[k] as string, "Ops review");
  const npt = Object.entries(by(f.events.filter((e) => e.event_type === "NPT"), "rig_id")).map(([r, es]) => [r, es.reduce((s2, e) => s2 + Number(e.duration_hr), 0)] as [string, number]).sort();
  drilling["files/Ops review - September.pptx"] = O.pptx([
    { title: "Ops review — September 2024", bullets: ["12 rigs, 60 wells, 9 months of data", "Focus: downtime, cost per foot, days vs AFE"] },
    { title: "NPT hours by rig", bullets: npt.map(([r, h]) => `${r}: ${h.toFixed(1)} h`).slice(0, 7) },
    { title: "Open questions", bullets: ["Downtime: unplanned only, or all NPT?", "Cost per foot: with or without mobilisation?", "R-07 March duplicates: deduped yet?"] },
    { title: "Actions", bullets: ["Label Finance vs Ops cost per foot", "Fix R-07 torque sensor", "Convert metric depths before comparing"] },
  ]);
  drilling["files/Board update Q3.pptx"] = O.pptx(asSlides(`# Board update — Q3 2024\n\n- Drilling on plan in Permian West and Montney South\n- Two wells over AFE days\n\n## Safety\n\n- Zero lost-time incidents\n- 41 stop-work calls\n\n## Cost\n\n- Cost per foot excludes mobilisation (Finance definition)\n- Ops view includes it for well comparisons`, "Board update"));
  chart(drilling, "files/Charts/NPT hours by rig.png", "NPT hours by rig, 2024", npt, "#4F46E5");
  const footage = months.map((m) => [m.slice(5), f.daily_reports.filter((r) => String(r.report_date).startsWith(m)).reduce((s2, r) => s2 + Math.max(0, Number(r.md_end) - Number(r.md_start)), 0)] as [string, number]);
  chart(drilling, "gdrive/Reports/Footage drilled by month.png", "Footage drilled by month (ft)", footage, "#0E9ACB");
  chart(drilling, "sharepoint/Finance/Job cost by month.png", "Job cost by month ($k)", months.map((m) => [m.slice(5), f.jobs.filter((j) => String(j.start_date).startsWith(m)).reduce((s2, j) => s2 + Number(j.cost_usd), 0) / 1000] as [string, number]), "#0F9B78");
}

{
  const f = buildLending().frames as unknown as Record<string, R[]>;
  for (const k of pickKeys(lending, /^los\/Loan files\/.*\.md$/, 25)) lending[k.replace("Loan files", "Loan estimates (PDF)").replace(/\.md$/, " - loan estimate.pdf")] = asPdf(lending[k] as string, "Loan estimate");
  for (const k of pickKeys(lending, /^gdrive\/Retail\/Branch reviews\/.*\.md$/)) lending[k.replace(/\.md$/, ".docx")] = asDocx(lending[k] as string, "Branch review");
  for (const k of pickKeys(lending, /^confluence\/.*\.md$/)) lending[k.replace(/^confluence\//, "confluence/PDF exports/").replace(/\.md$/, ".pdf")] = asPdf(lending[k] as string, "Confluence page");
  lending["ledger/Funding report 2024.xlsx"] = O.xlsx(pickKeys(lending, /^ledger\/Funding reports\/.*\.csv$/).map((k) => sheetFromCsv(k.split("/").pop()!.replace(".csv", ""), lending[k] as string)));
  lending["lockdesk/Rate sheets (last 5 days).xlsx"] = O.xlsx(pickKeys(lending, /^lockdesk\/Rate sheets\/.*\.csv$/, 5).map((k) => sheetFromCsv(k.split("/").pop()!.slice(0, 10), lending[k] as string)));
  lending["sharepoint/Finance/Branch P&L 2024.xlsx"] = O.xlsx(pickKeys(lending, /^sharepoint\/Finance\/Branch P&L\/.*\.csv$/).map((k) => sheetFromCsv(k.split("/").pop()!.slice(0, 2), lending[k] as string)));
  lending["sharepoint/Finance/Margin review Q3.pptx"] = O.pptx([
    { title: "Margin review — Q3 2024", bullets: ["Gain on sale vs all-in margin", "Investor mix shift toward private buyers"] },
    { title: "Two definitions", bullets: ["Finance: gain on sale + fees − origination cost", "Capital Markets: gain on sale only"] },
    { title: "By investor", bullets: Object.entries(by(f.fundings, "investor")).map(([inv, fs2]) => `${inv}: ${fs2.length} loans, ${money(fs2.reduce((s2, x) => s2 + Number(x.gain_on_sale_usd), 0))} gain on sale`) },
  ]);
  for (const a of f.applications.filter((x) => x.status === "Funded").slice(-12)) lending[`los/Closing disclosures/${a.app_id} closing disclosure.pdf`] = O.pdf(`Closing disclosure ${a.app_id}`, O.mdBlocks(`| | |\n|---|---|\n| Borrower | ${a.borrower_ref} |\n| Product | ${a.product} |\n| Loan amount | ${money(a.loan_amount)} |\n| LTV | ${a.ltv}% |\n| Channel | ${a.channel} |\n\nThis is a demo document generated for the AI Context Database.`));
  for (const k of pickKeys(lending, /^files\/Meeting notes\/.*\.md$/, 6)) lending[k.replace(/\.md$/, ".docx")] = asDocx(lending[k] as string, "Pipeline huddle");
  lending["files/Pipeline huddle deck.pptx"] = O.pptx(asSlides(`# Pipeline huddle\n\n- Pull-through counts the latest lock only\n- Wholesale is Broker since April\n\n## Phoenix\n\n- 14 files in underwriting > 5 days\n- Contract underwriter starts Monday\n\n## Actions\n\n- Report expired vs relocked separately\n- Fix B-07/B-08 loan amounts entered in thousands`, "Pipeline huddle"));
  chart(lending, "files/Charts/Applications by month.png", "Applications by month", months.map((m) => [m.slice(5), f.applications.filter((a) => String(a.app_date).startsWith(m)).length] as [string, number]), "#4F46E5");
  chart(lending, "gdrive/Reports/Funded volume by branch.png", "Funded loans by branch", Object.entries(by(f.applications.filter((a) => a.status === "Funded"), "branch_id")).sort().map(([b, xs]) => [b, xs.length] as [string, number]), "#0F9B78");
  chart(lending, "sharepoint/Finance/Gain on sale by investor.png", "Gain on sale by investor ($k)", Object.entries(by(f.fundings, "investor")).map(([inv, xs]) => [inv.split(" ")[0], xs.reduce((s2, x) => s2 + Number(x.gain_on_sale_usd), 0) / 1000] as [string, number]), "#7C4DFF");
}

{
  const f = buildSales().frames as unknown as Record<string, R[]>;
  for (const k of pickKeys(sales, /^cpq\/Quotes\/.*\.md$/, 25)) sales[k.replace("Quotes", "Quote PDFs").replace(/\.md$/, ".pdf")] = asPdf(sales[k] as string, "Quote");
  for (const k of pickKeys(sales, /^crm\/Account plans\/.*\.md$/, 15)) sales[k.replace(/\.md$/, ".docx")] = asDocx(sales[k] as string, "Account plan");
  for (const k of pickKeys(sales, /^gdrive\/RevOps\/QBRs\/.*\.md$/)) sales[k.replace(/\.md$/, ".pptx")] = O.pptx(asSlides(sales[k] as string, "QBR"));
  for (const k of pickKeys(sales, /^notion\/.*\.md$/)) sales[k.replace(/^notion\//, "notion/PDF exports/").replace(/\.md$/, ".pdf")] = asPdf(sales[k] as string, "Notion page");
  sales["sharepoint/Finance/Bookings FY2024.xlsx"] = O.xlsx(pickKeys(sales, /^sharepoint\/Finance\/Bookings\/.*\.csv$/).map((k) => sheetFromCsv(k.split("/").pop()!.replace(".csv", ""), sales[k] as string)));
  sales["sharepoint/Sales Ops/Commission calculator.xlsx"] = O.xlsx([sheetFromCsv("September", sales["sharepoint/Sales Ops/Commission statements Sep.csv"] as string), sheetFromCsv("Ramp", sales["hris/Ramp schedule.csv"] as string)]);
  for (const d of f.deals.filter((x) => x.stage === "Closed Won").slice(-12)) sales[`cpq/Signed order forms/${d.deal_id} order form.pdf`] = O.pdf(`Order form ${d.deal_id}`, O.mdBlocks(`Customer ${d.account_id} · ${d.deal_type} · signed ${d.close_date}\n\n| Item | Amount |\n|---|---|\n| Subscription (annual) | ${money(Number(d.amount_usd) - Number(d.services_usd ?? 0))} |\n| Professional services | ${money(d.services_usd ?? 0)} |\n| Total | ${money(d.amount_usd)} |\n\nThis is a demo document generated for the AI Context Database.`));
  for (const k of pickKeys(sales, /^files\/Meeting notes\/.*\.md$/, 6)) sales[k.replace(/\.md$/, ".docx")] = asDocx(sales[k] as string, "Forecast call");
  sales["files/Board deck Q3.pptx"] = O.pptx(asSlides(`# Board deck — Q3 2024\n\n- Two bookings numbers: Finance (ARR, services excluded) and Sales comp\n\n## Pipeline\n\n- Coverage 2.8x for Q4\n- SMB Velocity tracked separately since May\n\n## Asks\n\n- Agree on one bookings definition for external reporting`, "Board deck"));
  chart(sales, "files/Charts/Deals created by month.png", "Deals created by month", months.map((m) => [m.slice(5), f.deals.filter((d) => String(d.created_date).startsWith(m)).length] as [string, number]), "#4F46E5");
  chart(sales, "gdrive/Reports/Closed-won by segment.png", "Closed-won deals by segment", Object.entries(by(f.deals.filter((d) => d.stage === "Closed Won"), "segment")).map(([sg, xs]) => [sg, xs.length] as [string, number]), "#E0457A");
  chart(sales, "sharepoint/Finance/Won ARR by team.png", "Won amount by team ($k)", Object.entries(by(f.deals.filter((d) => d.stage === "Closed Won").map((d) => ({ ...d, team: f.reps.find((r) => r.rep_id === d.rep_id)?.team })), "team")).map(([t, xs]) => [t, xs.reduce((s2, d) => s2 + Number(d.amount_usd), 0) / 1000] as [string, number]), "#D97F00");
}

Promise.all(pending).then(() => {
  out("drilling", drilling);
  out("lending", lending);
  out("sales", sales);
});
