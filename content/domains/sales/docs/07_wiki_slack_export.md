# #revops-data — Wiki page + Slack export (curated)

Exported 2024-09-18 from the Data Platform wiki and the #revops-data Slack channel.

---
**[wiki] Known data issues — please read before building reports**

- **February EMEA deals are duplicated.** The CRM migration imported every deal created by an **EMEA** rep in
  **February 2024** twice, with a new `deal_id` and identical content. Dedupe on `(account_id, rep_id, created_date)`
  before counting or summing anything from `deals`.
- **SMB is now SMB Velocity.** The **SMB** segment was renamed **SMB Velocity** on **2024-05-01**. Deals created after
  that date say `SMB Velocity`; older ones say `SMB`. Same segment — always include both names.
- **Stale pipeline.** Reps rarely close out dead deals. A deal in an open stage with **no stage change for 90+ days**
  (as of the snapshot date) is not real pipeline. "Open pipeline" = an open stage AND a stage change within the last 90 days.
- **Thousands.** APAC reps' amounts (SR-129 to SR-132) are in thousands (legacy CPQ). ×1000.

---
**#revops-data (Slack)**

> **mia.r** 09:14 — why are EMEA deal counts in Feb doubled?
> **kofi.a** 09:16 — migration dupes, see wiki. distinct account + rep + created date
>
> **lena.k** 11:02 — source is null on a bunch of deals, are those sales-sourced?
> **ahmed.h** 11:05 — no!! null = unattributed, still under review. data guide 2.1
>
> **tom.b** 15:40 — SR-130's average deal is $38??
> **kofi.a** 15:41 — thousands. all of APAC.
>
> **jo.okafor** 16:20 — reminder: quarters are fiscal, the fiscal year starts 1 February. Q2 = May–July.
