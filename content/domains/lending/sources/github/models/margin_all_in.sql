-- margin all in
select app_id, gain_on_sale_usd + fee_income_usd - orig_cost_usd as margin
from {{ source('northstar', 'fundings' ) }}
