"""Synthetic data generator for Ridgeline Energy (drilling operations).

Builds a clean simulation of rigs drilling wellbores, then hands the frames to
``data.traps`` which plants the eight documented traps (see
``domains/drilling/rules.yaml``). Everything is driven by one fixed seed so the
eval set's gold answers stay stable.

Usage:
    python -m data.generator            # writes data/output/ridgeline.duckdb
    python -m data.generator --out x.duckdb
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from data import traps

SEED = 42
START = date(2024, 1, 1)
AS_OF = date(2024, 9, 30)  # data snapshot date; "current" means as of this day
ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "data" / "output" / "ridgeline.duckdb"
WELL_PLANS_DOC = ROOT / "domains" / "drilling" / "docs" / "08_well_plan_summaries.md"

COUNTRIES = {
    "USA": {"fields": ["Eagle North", "Permian West"], "lat": (31.0, 33.5), "lon": (-104.0, -101.0)},
    "Canada": {"fields": ["Montney South"], "lat": (55.0, 57.0), "lon": (-121.5, -119.0)},
    "Norway": {"fields": ["Haltenbanken"], "lat": (64.0, 65.5), "lon": (6.5, 8.5)},
    "Argentina": {"fields": ["Vaca Muerta"], "lat": (-38.8, -37.5), "lon": (-69.5, -68.0)},
}

# rig_id, name, contractor, type, country
RIGS = [
    ("R-01", "Ridgeline 1", "Apex Drilling", "Land", "USA"),
    ("R-02", "Ridgeline 2", "Apex Drilling", "Land", "USA"),
    ("R-03", "Nordic Star", "Borealis Drilling", "Jack-up", "Norway"),
    ("R-04", "Prairie Hawk", "Titan Rigs", "Land", "Canada"),
    ("R-05", "Prairie Falcon", "Titan Rigs", "Land", "Canada"),
    ("R-06", "Pampa 1", "Meridian Drilling", "Land", "Argentina"),
    ("R-07", "Pampa 2", "Meridian Drilling", "Land", "Argentina"),
    ("R-08", "Ridgeline 8", "Apex Drilling", "Land", "USA"),
    ("R-09", "Desert Fox", "Titan Rigs", "Land", "USA"),
    ("R-10", "Lone Star", "Apex Drilling", "Land", "USA"),
    ("R-11", "Nordic Wind", "Borealis Drilling", "Semi-sub", "Norway"),
    ("R-12", "Pampa 3", "Meridian Drilling", "Land", "Argentina"),
]

NPT_CATEGORIES = [
    # category, weight, mean duration hr, is it an unplanned breakdown?
    ("Equipment Failure", 0.30, 5.0),
    ("Stuck Pipe", 0.12, 9.0),
    ("Well Control", 0.05, 7.0),
    ("Waiting on Weather", 0.15, 6.0),
    ("Waiting on Materials", 0.18, 4.0),
    ("Planned Maintenance", 0.20, 4.0),
]
NPT_DESCRIPTIONS = {
    "Equipment Failure": ["Top drive fault", "Mud pump #2 failure", "Drawworks brake issue", "Iron roughneck hydraulic leak"],
    "Stuck Pipe": ["Differential sticking at casing shoe", "Pack-off while tripping", "Key-seat in build section"],
    "Well Control": ["Kick taken, shut in and circulated out", "Flow check positive, weighted up mud"],
    "Waiting on Weather": ["High winds, crane ops suspended", "Lightning in area", "Heavy snow, road closed"],
    "Waiting on Materials": ["Waiting on casing delivery", "Waiting on cement unit", "Waiting on mud chemicals"],
    "Planned Maintenance": ["Scheduled slip-and-cut", "Planned BOP maintenance", "Scheduled top drive service"],
}
RESPONSIBLE = [("Contractor", 0.40), ("Operator", 0.28), ("Service Company", 0.17), (None, 0.15)]

SERVICE_CONTRACTORS = {
    "Cementing": ["Halvorsen Services", "Granite Cementing"],
    "Wireline Logging": ["Kestrel Wireline", "Summit Logging"],
    "Mud Services": ["Bluewater Fluids", "Halvorsen Services"],
    "Casing Running": ["Granite Cementing", "Summit Logging"],
}
SENSORS = {
    # sensor, unit, base, noise
    "hookload": ("klbf", 220.0, 25.0),
    "standpipe_pressure": ("psi", 3200.0, 450.0),
    "torque": ("kft_lbf", 18.0, 4.0),
    "gas": ("ppm", 120.0, 110.0),
}

FT_PER_M = 3.28084


@dataclass
class Frames:
    wells: pd.DataFrame
    wellbores: pd.DataFrame
    rigs: pd.DataFrame
    daily_reports: pd.DataFrame
    events: pd.DataFrame
    jobs: pd.DataFrame
    bit_runs: pd.DataFrame
    sensor_readings: pd.DataFrame
    maintenance: pd.DataFrame
    well_locations: pd.DataFrame

    def items(self):
        return [(k, getattr(self, k)) for k in self.__dataclass_fields__]


def _pick(rng, options):
    labels = [o[0] for o in options]
    weights = np.array([o[1] for o in options], dtype=float)
    return labels[rng.choice(len(labels), p=weights / weights.sum())]


def simulate(seed: int = SEED) -> Frames:
    """Clean simulation: rigs drill wellbores sequentially from START to AS_OF."""
    rng = np.random.default_rng(seed)
    wells, wellbores, reports, events, jobs, bits, maint, locs = [], [], [], [], [], [], [], []
    well_seq = 0
    total_days = (AS_OF - START).days + 1

    rigs_df = pd.DataFrame(
        [
            {
                "rig_id": r[0],
                "rig_name": r[1],
                "contractor": r[2],
                "rig_type": r[3],
                "country": r[4],
                "day_rate_usd": int(rng.integers(18, 34) * 1000 if r[3] == "Land" else rng.integers(180, 320) * 1000),
            }
            for r in RIGS
        ]
    )

    for rig_id, _name, contractor, rig_type, country in RIGS:
        # Rigs start mid-well: stagger the first spud so not every rig starts on Jan 1.
        day = int(rng.integers(0, 20))
        while day < total_days - 3:
            well_seq += 1
            well_id = f"W-{well_seq:03d}"
            field = str(rng.choice(COUNTRIES[country]["fields"]))
            spud = START + timedelta(days=day)
            is_offshore = rig_type != "Land"
            base_td = float(rng.uniform(9000, 17000) if not is_offshore else rng.uniform(11000, 19000))
            n_bores = 2 if rng.random() < 0.3 else 1
            well_last_day = day
            for b in range(n_bores):
                wb_id = f"{well_id}-{'MB' if b == 0 else 'ST1'}"
                kickoff = 0.0 if b == 0 else round(base_td * rng.uniform(0.5, 0.7), -1)
                target = round(base_td * (1.0 if b == 0 else rng.uniform(0.95, 1.1)), -1)
                exp_rop = rng.uniform(22, 40) if not is_offshore else rng.uniform(18, 32)
                exp_days = (target - kickoff) / (exp_rop * 13) + 4
                afe_days = int(max(6, round(exp_days * rng.uniform(0.85, 1.0))))
                wellbores.append(
                    {
                        "wellbore_id": wb_id,
                        "well_id": well_id,
                        "wellbore_name": f"{well_id} {'Main Bore' if b == 0 else 'Sidetrack 1'}",
                        "wellbore_type": "Main" if b == 0 else "Sidetrack",
                        "kickoff_md": kickoff,
                        "target_depth": target,
                        "afe_days": afe_days,
                    }
                )
                md = kickoff
                completion_days = int(rng.integers(3, 8))
                done_drilling_day = None
                bit_no, bit_md_in, bit_hours = 1, md, 0.0
                bit_type = "PDC" if rng.random() < 0.7 else "Roller Cone"
                bit_size = 12.25
                while day < total_days:
                    rdate = START + timedelta(days=day)
                    report_start = datetime.combine(rdate, datetime.min.time()) + timedelta(hours=6)
                    # NPT events for this report day (06:00 -> 06:00).
                    npt_hours = 0.0
                    n_ev = rng.poisson(0.55)
                    for _ in range(n_ev):
                        cat_i = rng.choice(len(NPT_CATEGORIES), p=np.array([c[1] for c in NPT_CATEGORIES]) / sum(c[1] for c in NPT_CATEGORIES))
                        cat, _w, mean_dur = NPT_CATEGORIES[cat_i]
                        if cat == "Waiting on Weather" and not is_offshore and rng.random() < 0.5:
                            cat, mean_dur = "Equipment Failure", 5.0
                        dur = float(np.clip(rng.gamma(2.0, mean_dur / 2.0), 0.5, 14.0))
                        dur = round(dur * 4) / 4
                        if npt_hours + dur > 20:
                            continue
                        offset = float(rng.uniform(0, 24 - dur))
                        st = report_start + timedelta(hours=round(offset * 4) / 4)
                        resp = "Contractor" if cat == "Planned Maintenance" else _pick(rng, RESPONSIBLE)
                        if cat == "Waiting on Weather":
                            resp = "Operator"
                        events.append(
                            {
                                "rig_id": rig_id,
                                "wellbore_id": wb_id,
                                "start_ts": st,
                                "end_ts": st + timedelta(hours=dur),
                                "duration_hr": dur,
                                "event_type": "NPT",
                                "npt_category": cat,
                                "responsible_party": resp,
                                "description": str(rng.choice(NPT_DESCRIPTIONS[cat])),
                            }
                        )
                        npt_hours += dur
                    if rng.random() < 0.06:  # routine operational events (not NPT)
                        st = report_start + timedelta(hours=float(rng.integers(0, 20)))
                        events.append(
                            {
                                "rig_id": rig_id,
                                "wellbore_id": wb_id,
                                "start_ts": st,
                                "end_ts": st + timedelta(hours=4),
                                "duration_hr": 4.0,
                                "event_type": "Operation",
                                "npt_category": None,
                                "responsible_party": "Operator",
                                "description": str(rng.choice(["BOP pressure test", "Casing run", "Cement job", "Wireline logging run"])),
                            }
                        )
                    md_start = md
                    if done_drilling_day is None:
                        drill_hours = float(np.clip(rng.normal(14, 3), 2, 24 - npt_hours))
                        depth_factor = 1.0 - 0.45 * (md / max(target, 1))
                        rop = max(8.0, exp_rop * depth_factor * rng.uniform(0.75, 1.25))
                        md = min(target, md + drill_hours * rop)
                        bit_hours += drill_hours
                        if md >= target or bit_hours > rng.uniform(70, 140):
                            bits.append(
                                {
                                    "wellbore_id": wb_id,
                                    "rig_id": rig_id,
                                    "bit_number": bit_no,
                                    "bit_type": bit_type,
                                    "bit_size_in": bit_size,
                                    "md_in_ft": round(bit_md_in, 1),
                                    "md_out_ft": round(md, 1),
                                    "drilling_hours": round(bit_hours, 1),
                                    "dull_grade": f"{rng.integers(1, 6)}-{rng.integers(1, 6)}-{rng.choice(['WT', 'BT', 'CT', 'NO'])}",
                                }
                            )
                            bit_no += 1
                            bit_md_in, bit_hours = md, 0.0
                            bit_type = "PDC" if rng.random() < 0.7 else "Roller Cone"
                            bit_size = 8.5 if md > target * 0.55 else 12.25
                        if md >= target:
                            done_drilling_day = day
                        status_note = "Drilling ahead"
                    else:
                        drill_hours = 0.0
                        status_note = str(rng.choice(["Running casing", "Cementing", "Logging", "Rigging down"]))
                    reports.append(
                        {
                            "rig_id": rig_id,
                            "wellbore_id": wb_id,
                            "report_date": rdate,
                            "md_start": round(md_start, 1),
                            "md_end": round(md, 1),
                            "drilling_hours": round(drill_hours, 2),
                            "npt_hours": round(npt_hours, 2),
                            "status_note": status_note,
                        }
                    )
                    day += 1
                    if done_drilling_day is not None and day - done_drilling_day > completion_days:
                        break
                well_last_day = day
                # Service jobs per wellbore
                wb_end = reports[-1]["report_date"]
                for job_type, cos in SERVICE_CONTRACTORS.items():
                    jc = str(rng.choice(cos))
                    jobs.append(
                        {
                            "wellbore_id": wb_id,
                            "contractor": jc,
                            "job_type": job_type,
                            "start_date": wb_end - timedelta(days=int(rng.integers(1, 6))),
                            "end_date": wb_end,
                            "cost_usd": float(round(rng.uniform(60, 420) * 1000, -2)),
                            "mobilisation_usd": float(round(rng.uniform(8, 45) * 1000, -2)),
                        }
                    )
                jobs.append(
                    {
                        "wellbore_id": wb_id,
                        "contractor": contractor,
                        "job_type": "Drilling Contract",
                        "start_date": wb_end - timedelta(days=afe_days),
                        "end_date": wb_end,
                        "cost_usd": float(round(rigs_df.set_index("rig_id").loc[rig_id, "day_rate_usd"] * rng.uniform(0.9, 1.4) * afe_days, -2)),
                        "mobilisation_usd": float(round(rng.uniform(40, 160) * 1000, -2)),
                    }
                )
                if day >= total_days:
                    break
            still_drilling = day >= total_days
            wells.append(
                {
                    "well_id": well_id,
                    "well_name": f"{field.split()[0]} {well_seq:03d}",
                    "field": field,
                    "country": country,
                    "operator": "Ridgeline Energy",
                    "status": "Drilling" if still_drilling else str(rng.choice(["Completed", "Completed", "Suspended"])),
                    "spud_date": spud,
                    "current_rig_id": rig_id,
                }
            )
            lat, lon = COUNTRIES[country]["lat"], COUNTRIES[country]["lon"]
            locs.append(
                {
                    "well_id": well_id,
                    "latitude": round(float(rng.uniform(*lat)), 5),
                    "longitude": round(float(rng.uniform(*lon)), 5),
                    "basin": {"USA": "Permian", "Canada": "WCSB", "Norway": "Norwegian Sea", "Argentina": "Neuquen"}[country],
                    "surface_elevation_m": round(float(rng.uniform(0, 1200)) if country != "Norway" else 0.0, 1),
                }
            )
            # Rig move to next well
            day = well_last_day + int(rng.integers(4, 12))

        # Maintenance records per rig
        for _ in range(int(rng.integers(10, 22))):
            st = datetime.combine(START, datetime.min.time()) + timedelta(hours=float(rng.uniform(0, (total_days - 2) * 24)))
            mt = "planned" if rng.random() < 0.6 else "corrective"
            dur = float(rng.uniform(2, 10) if mt == "planned" else rng.uniform(3, 30))
            maint.append(
                {
                    "rig_id": rig_id,
                    "equipment": str(rng.choice(["Top Drive", "Mud Pump 1", "Mud Pump 2", "Drawworks", "BOP Stack", "Generator"])),
                    "maint_type": mt,
                    "start_ts": st,
                    "end_ts": st + timedelta(hours=round(dur, 1)),
                    "cost_usd": float(round(rng.uniform(2, 60) * 1000 if mt == "planned" else rng.uniform(10, 180) * 1000, -1)),
                }
            )

    # A handful of permitted-but-unspudded wells.
    for _ in range(4):
        well_seq += 1
        country = str(rng.choice(list(COUNTRIES)))
        field = str(rng.choice(COUNTRIES[country]["fields"]))
        wells.append(
            {
                "well_id": f"W-{well_seq:03d}",
                "well_name": f"{field.split()[0]} {well_seq:03d}",
                "field": field,
                "country": country,
                "operator": "Ridgeline Energy",
                "status": "Planned",
                "spud_date": None,
                "current_rig_id": None,
            }
        )
        lat, lon = COUNTRIES[country]["lat"], COUNTRIES[country]["lon"]
        locs.append(
            {
                "well_id": f"W-{well_seq:03d}",
                "latitude": round(float(rng.uniform(*lat)), 5),
                "longitude": round(float(rng.uniform(*lon)), 5),
                "basin": {"USA": "Permian", "Canada": "WCSB", "Norway": "Norwegian Sea", "Argentina": "Neuquen"}[country],
                "surface_elevation_m": 0.0,
            }
        )

    reports_df = pd.DataFrame(reports)
    sensors_df = _simulate_sensors(rng, reports_df)

    def with_id(df: pd.DataFrame, col: str, prefix: str) -> pd.DataFrame:
        df = df.reset_index(drop=True)
        df.insert(0, col, [f"{prefix}{i + 1:06d}" for i in range(len(df))])
        return df

    return Frames(
        wells=pd.DataFrame(wells),
        wellbores=pd.DataFrame(wellbores),
        rigs=rigs_df,
        daily_reports=with_id(reports_df, "report_id", "DR"),
        events=with_id(pd.DataFrame(events).sort_values("start_ts", kind="stable"), "event_id", "EV"),
        jobs=with_id(pd.DataFrame(jobs), "job_id", "JB"),
        bit_runs=with_id(pd.DataFrame(bits), "bit_run_id", "BR"),
        sensor_readings=sensors_df,
        maintenance=with_id(pd.DataFrame(maint).sort_values("start_ts", kind="stable"), "maint_id", "MT"),
        well_locations=pd.DataFrame(locs),
    )


def _simulate_sensors(rng, reports: pd.DataFrame) -> pd.DataFrame:
    """One snapshot every 3 hours per sensor while a wellbore is active."""
    spans = reports.groupby("wellbore_id")["report_date"].agg(["min", "max"]).reset_index()
    rows = []
    for wb, d0, d1 in spans.itertuples(index=False):
        t0 = datetime.combine(d0, datetime.min.time()) + timedelta(hours=6)
        n = ((d1 - d0).days + 1) * 8
        ts = [t0 + timedelta(hours=3 * i) for i in range(n)]
        for sensor, (unit, base, noise) in SENSORS.items():
            drift = np.linspace(0, base * 0.25, n)
            vals = base + drift + rng.normal(0, noise, n)
            if sensor == "gas":
                vals = np.abs(vals)
            for t, v in zip(ts, vals):
                rows.append((wb, sensor, unit, t, 1, round(float(v), 2)))
                if rng.random() < 0.04:  # re-sent / corrected snapshot at the same timestamp
                    rows.append((wb, sensor, unit, t, 2, round(float(v + rng.normal(0, noise / 2)), 2)))
    return pd.DataFrame(rows, columns=["wellbore_id", "sensor", "unit", "snap_ts", "snap_key", "value"])


SCHEMA_DDL = {
    "rigs": "rig_id VARCHAR PRIMARY KEY, rig_name VARCHAR, contractor VARCHAR, rig_type VARCHAR, country VARCHAR, day_rate_usd INTEGER",
    "wells": "well_id VARCHAR PRIMARY KEY, well_name VARCHAR, field VARCHAR, country VARCHAR, operator VARCHAR, status VARCHAR, spud_date DATE, current_rig_id VARCHAR",
    "wellbores": "wellbore_id VARCHAR PRIMARY KEY, well_id VARCHAR, wellbore_name VARCHAR, wellbore_type VARCHAR, kickoff_md DOUBLE, target_depth DOUBLE, afe_days INTEGER",
    "daily_reports": "report_id VARCHAR PRIMARY KEY, rig_id VARCHAR, wellbore_id VARCHAR, report_date DATE, md_start DOUBLE, md_end DOUBLE, drilling_hours DOUBLE, npt_hours DOUBLE, status_note VARCHAR",
    "events": "event_id VARCHAR PRIMARY KEY, rig_id VARCHAR, wellbore_id VARCHAR, start_ts TIMESTAMP, end_ts TIMESTAMP, duration_hr DOUBLE, event_type VARCHAR, npt_category VARCHAR, responsible_party VARCHAR, description VARCHAR",
    "jobs": "job_id VARCHAR PRIMARY KEY, wellbore_id VARCHAR, contractor VARCHAR, job_type VARCHAR, start_date DATE, end_date DATE, cost_usd DOUBLE, mobilisation_usd DOUBLE",
    "bit_runs": "bit_run_id VARCHAR PRIMARY KEY, wellbore_id VARCHAR, rig_id VARCHAR, bit_number INTEGER, bit_type VARCHAR, bit_size_in DOUBLE, md_in_ft DOUBLE, md_out_ft DOUBLE, drilling_hours DOUBLE, dull_grade VARCHAR",
    "sensor_readings": "wellbore_id VARCHAR, sensor VARCHAR, unit VARCHAR, snap_ts TIMESTAMP, snap_key INTEGER, value DOUBLE",
    "maintenance": "maint_id VARCHAR PRIMARY KEY, rig_id VARCHAR, equipment VARCHAR, maint_type VARCHAR, start_ts TIMESTAMP, end_ts TIMESTAMP, cost_usd DOUBLE",
    "well_locations": "well_id VARCHAR PRIMARY KEY, latitude DOUBLE, longitude DOUBLE, basin VARCHAR, surface_elevation_m DOUBLE",
}


def write_duckdb(frames: Frames, out: Path) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.exists():
        out.unlink()
    con = duckdb.connect(str(out))
    for name, ddl in SCHEMA_DDL.items():
        df = getattr(frames, name)
        cols = [c.split()[0] for c in ddl.split(", ")]
        con.execute(f"CREATE TABLE {name} ({ddl})")
        con.register("_df", df[cols])
        con.execute(f"INSERT INTO {name} SELECT * FROM _df")
        con.unregister("_df")
    con.close()


def write_well_plan_doc(frames: Frames, path: Path = WELL_PLANS_DOC) -> None:
    """Document 8 is generated from the plan values so it always matches the data."""
    wb = frames.wellbores.merge(frames.wells[["well_id", "well_name", "field"]], on="well_id")
    lines = [
        "# Well Plan Summaries — Ridgeline Energy Drilling Engineering",
        "",
        "Owner: Drilling Engineering (plans team). Issued with each AFE (Authorisation for Expenditure).",
        "",
        "## How to read the plan columns",
        "",
        "- `wellbores.target_depth` is the **planned total depth, measured depth (MD), in feet**, for every rig — "
        "including the metric rigs. Plans are always issued in feet.",
        "- `wellbores.afe_days` is the **planned number of days** from first report to rig release for that wellbore. "
        "A wellbore is *over plan* when its count of distinct report days exceeds `afe_days`.",
        "- `wellbores.kickoff_md` is the MD (ft) where a sidetrack leaves the main bore; it is 0 for main bores. "
        "Footage for a sidetrack is measured from the kickoff point, not from surface.",
        "",
        "## Plan register",
        "",
        "| Wellbore | Well | Field (at plan time) | Type | Planned MD (ft) | Kickoff MD (ft) | AFE days |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in wb.itertuples(index=False):
        lines.append(
            f"| {r.wellbore_id} | {r.well_name} | {r.field} | {r.wellbore_type} | {r.target_depth:,.0f} | {r.kickoff_md:,.0f} | {r.afe_days} |"
        )
    path.write_text("\n".join(lines) + "\n")


def build(out: Path = DEFAULT_DB, seed: int = SEED) -> Frames:
    frames = traps.apply_all(simulate(seed), seed=seed)
    write_duckdb(frames, out)
    write_well_plan_doc(frames)
    return frames


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=DEFAULT_DB)
    ap.add_argument("--seed", type=int, default=SEED)
    args = ap.parse_args()
    frames = build(args.out, args.seed)
    for name, df in frames.items():
        print(f"{name:16s} {len(df):>8,d} rows")
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
