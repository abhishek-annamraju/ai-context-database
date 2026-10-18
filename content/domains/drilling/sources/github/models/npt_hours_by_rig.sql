-- NPT hours per rig and report day (report day starts at 06:00)
select
  rig_id,
  date_trunc('day', start_ts - interval '6 hours')::date as report_day,
  npt_category,
  sum(duration_hr) as npt_hours
from {{ source('ridgeline', 'events') }}
where event_type = 'NPT'
group by 1, 2, 3
