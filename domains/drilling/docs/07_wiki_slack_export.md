# #drilling-data — Wiki page + Slack export (curated)

Exported 2024-09-20 from the Data Platform wiki and the #drilling-data Slack channel.

---
**[wiki] Known data issues — please read before building reports**

- **R-07 March reports are duplicated.** The Pampa 2 (R-07) DDRs for **March 2024** were loaded twice during the
  ETL migration. Every March row for R-07 exists twice with a different `report_id` but identical content. Dedupe
  on `(rig_id, report_date)` before summing or counting anything from `daily_reports`.
- **Metric rigs.** Nordic Star (**R-03**) and Nordic Wind (**R-11**) report `md_start` / `md_end` in **metres**,
  despite the DDR standard. Multiply by **3.28084** to get feet. All other rigs and all `bit_runs` are in feet.
- **Eagle North is now EN-Block.** The Eagle North field was renamed **EN-Block** on **2024-07-01**. Wells spudded
  after that date carry `field = 'EN-Block'`; older wells still say `Eagle North`. They are the same field — always
  include both names.
- **Stale well statuses.** `wells.status` is updated by hand and lags. A well that says `Drilling` but has had **no
  daily report for 60+ days** (as of the snapshot date) is not really drilling — treat it as stale. "Currently
  drilling" = status `Drilling` AND a report within the last 60 days.

---
**#drilling-data (Slack)**

> **sam.ortiz** 09:14 — anyone know why R-07 footage in March looks 2x?
> **priya.n** 09:16 — dupes from the migration, see wiki. group by rig + report_date
> **sam.ortiz** 09:17 — 🙏
>
> **lena.k** 11:02 — is a null responsible_party the operator? dashboards show it under Operator
> **ahmed.h** 11:05 — no!! null = under review. NPT manual 3.2. please fix the dashboard
>
> **tom.b** 15:40 — R-11 depths look tiny, like 4,000
> **priya.n** 15:41 — metres. R-03 too.
>
> **jo.okafor** 16:20 — reminder: report day is 06:00–06:00. An 02:00 event belongs to the previous day's DDR.
