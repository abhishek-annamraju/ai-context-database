# bi-metrics

Metric definitions and dbt models behind the BI dashboards.

- `metrics.yaml`: metric catalogue (owners, grain, filters)
- `models/`: dbt models over the `ridgeline` schema
- CI runs `dbt build` against staging on every PR

Owners: BI team (#bi-help).
