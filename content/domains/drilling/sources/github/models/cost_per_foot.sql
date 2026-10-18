-- Finance definition: excludes mobilisation. Ops variant lives in cost_per_foot_ops.sql
with cost as (
  select wellbore_id, sum(cost_usd) as cost_usd
  from {{ source('ridgeline', 'jobs') }}
  group by 1
), footage as (
  select wellbore_id, max(md_end) - min(md_start) as feet
  from {{ ref('daily_reports_dedup') }}
  group by 1
)
select c.wellbore_id, c.cost_usd / nullif(f.feet, 0) as cost_per_foot
from cost c join footage f using (wellbore_id)
