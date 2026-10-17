# Drilling Glossary — Ridgeline Energy

Owner: Drilling Engineering (J. Okafor). Last reviewed: 2024-02-12.

## Depth

- **MD (Measured Depth)** — length of the hole measured along the wellbore path. All progress, footage and
  cost-per-foot figures use MD. Stored in `daily_reports.md_start` / `md_end` and `bit_runs.md_in_ft` / `md_out_ft`.
- **TVD (True Vertical Depth)** — vertical distance from surface to the bit. Not stored in the operational tables;
  never substitute TVD for MD in a footage calculation.
- **TD (Total Depth)** — the final planned or reached MD of a wellbore. "Planned TD" is `wellbores.target_depth`.
- **Footage drilled** — MD gained over a period: `md_end - md_start` summed over report days. For a whole wellbore,
  footage = deepest MD reached minus the starting MD (the kickoff point for a sidetrack, 0 for a main bore).

## Performance

- **ROP (Rate of Penetration)** — feet drilled per on-bottom drilling hour. An *average ROP* for a group of bit
  runs or reports is total footage divided by total drilling hours — **not** the mean of the individual ROPs.
- **Spud / spud date** — the moment drilling of a new well starts. `wells.spud_date`. Wells with no spud date have
  not started (status `Planned`).
- **Rig release** — the last report day of a wellbore before the rig moves.

## Lost time

- **NPT (Non-Productive Time)** — any time the rig is not making planned progress: equipment failures, stuck pipe,
  well-control incidents, waiting on weather, waiting on materials, and also planned maintenance stops.
  Recorded one row per event in `events` with `event_type = 'NPT'`. See the NPT Classification Manual for how NPT is
  split into categories and who is responsible.
- **Kick** — an unplanned influx of formation fluid into the wellbore. Logged as NPT category `Well Control`.
- **Stuck pipe** — drill string cannot be moved. NPT category `Stuck Pipe`.
- **WOW** — waiting on weather.

## Wells and wellbores

- **Well** — the surface location and the permit (`wells`). One well can have several wellbores.
- **Wellbore** — one drilled hole (`wellbores`). `MB` = main bore, `ST1` = first sidetrack.
- **Sidetrack** — a new hole drilled off an existing wellbore from the *kickoff point* (`wellbores.kickoff_md`).
