-- Pull-through: funded / locked, latest lock per application only
with latest_lock as (
  select distinct on (app_id) app_id, lock_status
  from {{ source('northstar', 'rate_locks') }}
  order by app_id, lock_seq desc
)
select a.channel,
  count(f.app_id)::float / nullif(count(l.app_id), 0) as pull_through
from latest_lock l
join {{ source('northstar', 'applications') }} a using (app_id)
left join {{ source('northstar', 'fundings') }} f using (app_id)
group by 1
