# NPT Classification Manual — Rev. C

Owner: Drilling Performance team (A. Haddad). Approved by: VP Drilling. Date: 2024-01-20.

## 1. Categories

Every NPT event (`events.event_type = 'NPT'`) carries exactly one `npt_category`:

| Category | Planned? | Counts as downtime? |
|---|---|---|
| Equipment Failure | No | **Yes** |
| Stuck Pipe | No | **Yes** |
| Well Control | No | **Yes** |
| Waiting on Weather | No | No (external) |
| Waiting on Materials | No | No (logistics) |
| Planned Maintenance | Yes | No |

Rows with `event_type = 'Operation'` (BOP tests, casing runs, cement jobs, logging runs) are productive time and are
never NPT.

## 2. Downtime

2.1 **Downtime means unplanned breakdown time only**: the sum of `duration_hr` for the three categories
Equipment Failure, Stuck Pipe and Well Control.

2.2 "Total NPT" or "lost time" is all NPT categories, including planned maintenance and waiting time. Do not use
"downtime" and "NPT" interchangeably.

## 3. Responsibility

3.1 `events.responsible_party` is one of `Contractor`, `Operator`, `Service Company`.

3.2 **A NULL `responsible_party` means the event is still under review** by the NPT committee. It must be reported
as **"Under Review"**. It must never be assumed to be the operator or the contractor.

3.3 *NPT by contractor* means NPT events whose responsible party is `Contractor`, grouped by the drilling
contractor of the rig (`rigs.contractor`).

3.4 Waiting on Weather is always Operator responsibility. Planned Maintenance is always Contractor responsibility.

## 4. KPI

4.1 NPT % = NPT hours / (24 × days on wellbore).
