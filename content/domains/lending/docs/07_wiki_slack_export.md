# #lending-data — Wiki page + Slack export (curated)

Exported 2024-09-20 from the Data Platform wiki and the #lending-data Slack channel.

---
**[wiki] Known data issues — please read before building reports**

- **March broker applications are duplicated.** The broker portal re-sent every **Broker** channel application from
  **March 2024**. Each one exists twice with a different `app_id` but identical content. Dedupe on
  `(borrower_ref, app_date)` before counting or averaging anything from `applications`.
- **Conventional 30 is now Conventional 30 Fixed.** The LOS renamed the product **Conventional 30** to
  **Conventional 30 Fixed** on **2024-05-01**. Applications taken after that date say `Conventional 30 Fixed`; older
  ones say `Conventional 30`. They are the same product — always include both names.
- **Stale pipeline.** `applications.status` stays `In Process` when a borrower goes quiet. An application that says
  `In Process` but has had **no milestone for 45+ days** (as of the snapshot date) is not active pipeline. "Active
  pipeline" = status `In Process` AND a milestone within the last 45 days.
- **Thousands.** B-07 and B-08 loan amounts are in thousands (legacy LOS). ×1000.

---
**#lending-data (Slack)**

> **dee.park** 09:14 — why are broker apps in March double?
> **raj.s** 09:16 — portal re-send, see wiki. distinct borrower_ref + app_date
>
> **lena.k** 11:02 — investor is null on a bunch of jumbos, are those unsold?
> **ahmed.h** 11:05 — yes, null = portfolio. data guide 2.1
>
> **tom.b** 15:40 — Lakeside avg loan amount says $380??
> **raj.s** 15:41 — thousands. Columbus too.
>
> **jo.okafor** 16:20 — reminder: milestone times are UTC, the business day is Eastern (UTC−5). 01:00 UTC is the previous day.
