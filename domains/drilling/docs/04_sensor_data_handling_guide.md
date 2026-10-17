# Rig Sensor Data Handling Guide

Owner: Real-Time Operations Centre (RTOC) — data engineering (P. Nakamura). Version 2.0, 2024-03-04.

## 1. Table layout

`sensor_readings` holds one row per snapshot per sensor per wellbore: `snap_ts` (snapshot time), `snap_key`
(re-send counter), `value`, `unit`. Snapshots arrive every 3 hours.

Sensors: `hookload` (klbf), `standpipe_pressure` (psi), `torque` (kft_lbf), `gas` (ppm total gas).

## 2. Which reading is the latest?

2.1 When the edge gateway re-sends a snapshot it keeps `snap_ts` and increments `snap_key`. The re-sent row
**replaces** the earlier one — it may carry a corrected value, or a **NULL value meaning the reading was
invalidated** (sensor fault).

2.2 **The latest reading is the row with the highest `(snap_ts, snap_key)`**, even if its value is NULL. Do **not**
fall back to the latest non-null value: a NULL latest reading means "no valid current reading".

```sql
SELECT * FROM sensor_readings
QUALIFY ROW_NUMBER() OVER (PARTITION BY wellbore_id, sensor ORDER BY snap_ts DESC, snap_key DESC) = 1
```

2.3 The same rule applies to any single snapshot: for a given `snap_ts` use the highest `snap_key`.

## 3. Alarm thresholds

| Sensor | Alarm when |
|---|---|
| gas | value > 400 ppm |
| standpipe_pressure | value > 4,500 psi |
| torque | value > 28 kft_lbf |
| hookload | value > 320 klbf |

A wellbore is "in alarm" for a sensor when its latest (per 2.2) value exceeds the threshold.
