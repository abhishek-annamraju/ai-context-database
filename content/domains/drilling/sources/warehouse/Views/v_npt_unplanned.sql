create view v_npt_unplanned as
select * from ridgeline.events
where event_type = 'NPT' and npt_category in ('Equipment Failure', 'Stuck Pipe', 'Well Control');
