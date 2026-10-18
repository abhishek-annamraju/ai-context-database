-- maintenance cost by rig
select rig_id, sum(cost_usd) as cost_usd from {{ source('ridgeline', 'maintenance' ) }} group by 1
