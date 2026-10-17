"""Plants the eight documented data traps into a clean simulation.

Each trap is a small, separate function so the messiness report (Step 3) and
the tests can reason about exactly what was planted. The authoritative
description of every trap lives in ``domains/drilling/rules.yaml``.
"""
from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pandas as pd

FT_PER_M = 3.28084
DUPLICATED_RIG = "R-07"
DUPLICATED_MONTH = (2024, 3)
METRIC_RIGS = ("R-03", "R-11")
MOB_INCLUDED_CONTRACTORS = ("Apex Drilling", "Kestrel Wireline")
RENAME_FROM, RENAME_TO, RENAME_DATE = "Eagle North", "EN-Block", date(2024, 7, 1)
STALE_DAYS = 60
AS_OF = date(2024, 9, 30)


def trap1_duplicate_r07_march(f):
    """Rig R-07's March daily reports were loaded twice (new report_ids, same content)."""
    dr = f.daily_reports
    d = pd.to_datetime(dr["report_date"])
    mask = (dr["rig_id"] == DUPLICATED_RIG) & (d.dt.year == DUPLICATED_MONTH[0]) & (d.dt.month == DUPLICATED_MONTH[1])
    dup = dr[mask].copy()
    start = len(dr)
    dup["report_id"] = [f"DR{start + i + 1:06d}" for i in range(len(dup))]
    f.daily_reports = pd.concat([dr, dup], ignore_index=True)
    return {"duplicated_rows": int(len(dup))}


def trap2_metric_rigs(f):
    """Two rigs report depths in metres; everyone else (and the standard) uses feet."""
    dr = f.daily_reports
    mask = dr["rig_id"].isin(METRIC_RIGS)
    for col in ("md_start", "md_end"):
        dr.loc[mask, col] = (dr.loc[mask, col] / FT_PER_M).round(1)
    return {"metric_rows": int(mask.sum())}


def trap3_null_responsible(f, rng):
    """A NULL responsible_party means 'under review' - make sure enough exist to matter."""
    ev = f.events
    npt = ev.index[(ev["event_type"] == "NPT") & ev["responsible_party"].notna() & (ev["npt_category"] != "Planned Maintenance")]
    extra = rng.choice(npt, size=max(0, int(0.15 * (ev["event_type"] == "NPT").sum()) - int(ev["responsible_party"].isna().sum())), replace=False)
    ev.loc[extra, "responsible_party"] = None
    return {"null_responsible": int(ev["responsible_party"].isna().sum())}


def trap4_sensor_composite_key(f, rng):
    """The latest reading is the highest (snap_ts, snap_key), even when its value is NULL.

    For a set of wellbores the final snapshot is re-sent with snap_key=2 and a NULL
    value (reading invalidated); for another set it is re-sent with a corrected value.
    """
    sr = f.sensor_readings
    wbs = sorted(sr["wellbore_id"].unique())
    picks = rng.choice(len(wbs), size=12, replace=False)
    invalidated = [wbs[i] for i in picks[:6]]
    corrected = [wbs[i] for i in picks[6:]]
    last = sr.groupby(["wellbore_id", "sensor"])["snap_ts"].transform("max") == sr["snap_ts"]
    final_rows = sr[last & (sr["snap_key"] == 1)]
    # Drop any existing re-sends at the final timestamp for the picked wellbores so the planted row is key 2.
    picked = sr["wellbore_id"].isin(invalidated + corrected)
    sr = sr[~(last & (sr["snap_key"] > 1) & picked)]
    new = []
    for r in final_rows[final_rows["wellbore_id"].isin(invalidated + corrected)].itertuples(index=False):
        val = None if r.wellbore_id in invalidated else round(r.value * float(rng.uniform(1.15, 1.4)), 2)
        new.append((r.wellbore_id, r.sensor, r.unit, r.snap_ts, 2, val))
    f.sensor_readings = pd.concat([sr, pd.DataFrame(new, columns=sr.columns)], ignore_index=True).sort_values(
        ["wellbore_id", "sensor", "snap_ts", "snap_key"], kind="stable", ignore_index=True
    )
    return {"invalidated_wellbores": invalidated, "corrected_wellbores": corrected}


def trap5_field_rename(f):
    """Field 'Eagle North' was renamed 'EN-Block' on 2024-07-01; wells spudded after use the new name."""
    w = f.wells
    spud = pd.to_datetime(w["spud_date"])
    mask = (w["field"] == RENAME_FROM) & (spud >= pd.Timestamp(RENAME_DATE))
    w.loc[mask, "field"] = RENAME_TO
    w.loc[mask, "well_name"] = w.loc[mask, "well_name"].str.replace("Eagle", "EN", regex=False)
    return {"renamed_wells": w.loc[mask, "well_id"].tolist()}


def trap6_mobilisation(f):
    """For some contractors cost_usd already includes mobilisation; for the rest it is separate."""
    j = f.jobs
    mask = j["contractor"].isin(MOB_INCLUDED_CONTRACTORS)
    j.loc[mask, "cost_usd"] = j.loc[mask, "cost_usd"] + j.loc[mask, "mobilisation_usd"]
    return {"mob_included_rows": int(mask.sum())}


def trap7_stale_status(f, rng):
    """Some wells still say status='Drilling' although no report has arrived for 60+ days."""
    last = f.daily_reports.merge(f.wellbores[["wellbore_id", "well_id"]], on="wellbore_id").groupby("well_id")["report_date"].max()
    cutoff = AS_OF - timedelta(days=STALE_DAYS)
    w = f.wells
    cands = w[w["status"].isin(["Completed", "Suspended"]) & w["well_id"].map(lambda x: x in last.index and last[x] < cutoff)]
    chosen = sorted(rng.choice(cands["well_id"].to_numpy(), size=min(5, len(cands)), replace=False).tolist())
    w.loc[w["well_id"].isin(chosen), "status"] = "Drilling"
    return {"stale_drilling_wells": chosen}


def trap8_report_day(f):
    """The report day runs 06:00-06:00. Nothing to mutate - events are already timed that way;
    we only record how many NPT events start before 06:00 on their calendar date."""
    ev = f.events
    early = pd.to_datetime(ev["start_ts"]).dt.hour < 6
    return {"events_before_0600": int(early.sum())}


def apply_all(frames, seed: int = 42):
    rng = np.random.default_rng(seed + 1)
    manifest = {
        "trap1": trap1_duplicate_r07_march(frames),
        "trap2": trap2_metric_rigs(frames),
        "trap3": trap3_null_responsible(frames, rng),
        "trap4": trap4_sensor_composite_key(frames, rng),
        "trap5": trap5_field_rename(frames),
        "trap6": trap6_mobilisation(frames),
        "trap7": trap7_stale_status(frames, rng),
        "trap8": trap8_report_day(frames),
    }
    frames.manifest = manifest
    return frames
