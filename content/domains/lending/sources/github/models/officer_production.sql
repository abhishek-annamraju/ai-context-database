-- officer production
select officer_id, count(*) as apps from {{ source('northstar', 'applications' ) }} group by 1
