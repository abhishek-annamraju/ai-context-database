-- quota attainment
select rep_id, annual_quota_usd from {{ source('keyline', 'reps' ) }}
