create view v_active_wells as
select w.*, r.rig_name from ridgeline.wells w
left join ridgeline.rigs r on r.rig_id = w.current_rig_id
where w.status = 'Drilling';
