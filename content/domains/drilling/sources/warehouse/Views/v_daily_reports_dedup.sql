-- R-07 March reports were loaded twice; keep one per (rig, report day)
create view v_daily_reports_dedup as
select distinct on (rig_id, report_date) * from ridgeline.daily_reports
order by rig_id, report_date, report_id;
