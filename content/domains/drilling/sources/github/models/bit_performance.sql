-- bit performance
select wellbore_id, bit_type, sum(md_out_ft - md_in_ft) / nullif(sum(drilling_hours), 0) as rop
from {{ source('ridgeline', 'bit_runs' ) }} group by 1, 2
