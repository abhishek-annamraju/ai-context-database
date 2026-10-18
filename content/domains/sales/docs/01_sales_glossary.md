# Keyline Identity — Sales Glossary

Owner: Revenue Operations. Last reviewed: 2024-02-05.

Plain definitions of the words used in pipeline, bookings and forecast reports.

- **Deal**: one sales opportunity, one row in `deals`. `amount_usd` is the annual subscription value (ARR) the rep entered.
- **Won deal**: a deal whose `stage` is `Closed Won`; the close date is `close_date`.
- **Win rate**: won deals ÷ **closed** deals (`Closed Won` + `Closed Lost`). Open deals are not in the denominator.
- **Sales cycle**: days from `created_date` to `close_date`, closed deals only.
- **Services**: one-time implementation work (`services_usd`), not subscription.
- **Source**: where the deal came from (`deals.source`): Marketing, Sales, Partner.
- **NPS**: we run a customer survey, but NPS is not stored in the CRM tables.
- **Team**: the rep's sales team (`reps.team`): Strategic, Enterprise, Mid-Market or SMB.
