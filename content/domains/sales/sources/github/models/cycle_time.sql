-- cycle time
select deal_id, max(entered_ts) - min(entered_ts) as cycle from {{ source('keyline', 'stage_history' ) }} group by 1
