/**
 * Writes the extra files that sit inside each Step 2 system (channel exports, tag lists,
 * work orders, dbt models, bucket objects, sample uploads...). They are inventory only:
 * browsable, not part of the context documents the ladder and eval use.
 * Deterministic (seeded), and ids match the generated database. Run: npx tsx scripts/gen-source-files.ts
 */
import fs from "node:fs";
import path from "node:path";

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

type Files = Record<string, string>;
const out = (domain: string, files: Files) => {
  const root = path.join("content", "domains", domain, "sources");
  fs.rmSync(root, { recursive: true, force: true });
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body.trimStart());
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

out("drilling", drilling);
out("lending", lending);
out("sales", sales);
