-- turn times
select app_id, min(entered_ts) filter (where milestone = 'Application') as applied,
  min(entered_ts) filter (where milestone = 'Funded') as funded
from {{ source('northstar', 'milestones' ) }} group by 1
