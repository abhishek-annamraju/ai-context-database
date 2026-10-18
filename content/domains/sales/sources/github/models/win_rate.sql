-- win rate
select segment, count(*) filter (where stage = 'Closed Won')::float / nullif(count(*) filter (where stage in ('Closed Won', 'Closed Lost')), 0) as win_rate
from {{ source('keyline', 'deals' ) }} group by 1
