-- days vs afe
select b.wellbore_id, count(distinct r.report_date) as days, b.afe_days
from {{ source('ridgeline', 'wellbores' ) }} b join {{ source('ridgeline', 'daily_reports' ) }} r using (wellbore_id) group by 1, 3
