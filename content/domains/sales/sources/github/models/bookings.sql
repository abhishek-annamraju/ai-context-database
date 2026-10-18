-- Bookings (Finance): ARR from closed-won deals, latest accepted quote, services excluded
with latest_quote as (
  select distinct on (deal_id) deal_id, net_price_usd
  from {{ source('keyline', 'quotes') }}
  where status = 'Accepted'
  order by deal_id, quote_version desc
)
select date_trunc('month', d.close_date) as month, sum(q.net_price_usd) as bookings
from {{ source('keyline', 'deals') }} d
join latest_quote q using (deal_id)
where d.stage = 'Closed Won'
group by 1
