# Daily Drilling Reporting Standard (DDR) — v3.1

Owner: Operations Excellence (M. Lindqvist). Effective: 2023-11-01. Applies to all Ridgeline rigs.

## 1. Report day

1.1 The **report day runs from 06:00 to 06:00** local rig time. The report dated D covers 06:00 on D up to 06:00 on
D+1. It does **not** run midnight to midnight.

1.2 Anything timestamped (events, maintenance) belongs to the report day in which it *starts*. An event starting at
03:30 on 12 March belongs to the report day dated **11 March**. In SQL:
`CAST(start_ts - INTERVAL 6 HOUR AS DATE) AS report_date`.

1.3 `daily_reports.npt_hours` is the sum of NPT events starting within that report day.

## 2. One report per rig per day

2.1 Each rig files exactly one daily report per report day. Counting "days on well" or "reports filed" therefore
means counting **distinct report dates**, not rows.

## 3. Units policy

3.1 Depths in all Ridgeline reporting are expressed in **feet (ft) measured depth**.
3.2 Hours are decimal hours. Costs are USD.
3.3 Contractor rigs that cannot comply with 3.1 must be listed in the exceptions register maintained by
Operations Excellence.

## 4. Progress

4.1 Daily progress = `md_end - md_start` (MD, never TVD).
4.2 Reports after drilling has finished (casing, cementing, logging, rigging down) show zero progress and still
count as days on the wellbore.

## 5. Snapshot date

5.1 The current data snapshot is **2024-09-30**. "Current", "now" and "latest" questions are answered as of that date.
