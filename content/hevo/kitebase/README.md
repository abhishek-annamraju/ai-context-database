# Kitebase: synthetic data for /hevo-demo

Everything here is made up: Kitebase, its 200 customer accounts, its people, every id and every number.
Connector names (Postgres, Stripe, Salesforce and so on) refer to public products only; nothing here
comes from them, and the demo calls no live service. Not affiliated with Hevo Data.

## The week every step uses (times are local, IST)

1. **Thu 12 Nov, 16:00**: `new_checkout_v2` goes live for India in LaunchDarkly (`launchdarkly/flags.json`, fe-3).
2. **Fri 13 Nov**: Stripe card declines in India jump, almost all `authentication_required`; Zendesk billing
   tickets double (Fri to Sun: 8, against 4 the weekend before).
3. **Weekend**: free-to-paid upgrades drop 12% (67 to 59); Acme Corp and Brightline Logistics say
   "payment failed" on renewal calls (`fathom/calls.md`, CALL-14 and CALL-16).
4. **Mon 16 Nov, 02:00**: the Postgres replication slot falls behind during a long migration
   (`pipeline/log.json`, PL-14). `subscriptions` is stale for 6 hours, so the CFO's revenue dashboard is wrong.
   Fixed at 08:40 by re-syncing that one table.
5. **Mon 16 Nov, 06:10**: a new HubSpot property `renewal_risk` appears (schema drift, PL-15).
6. **Mon 16 Nov, 10:30**: the flag is rolled back for India (fe-5); declines are back to normal by Tuesday.

The demo looks at the week at three moments (`company.json`, `asOf`): health at Mon 08:00, answers at
Mon 09:00, learning at Tue 18:00.

## Files

| Folder | What | How it was made |
|---|---|---|
| `postgres/`, `mysql/`, `stripe/`, `salesforce/`, `hubspot/`, `zendesk/`, `googleads/` | Accounts, users, subscriptions, invoices, charges, deals, tickets, ad spend | `node scripts/hevo-seed.mjs` (seeded, so it always writes the same files), then committed |
| `launchdarkly/flags.json`, `fathom/calls.md` | Flag changes and call snippets | Written by hand |
| `pipeline/` | Connectors, the pipeline log (16 seeded failures) and lineage | Written by hand |
| `context/` | Roles and their 43 questions, topic owners, delivery preferences, glossary, golden set | Written by hand |

Every file can be edited by hand. If you re-run the seed script, it overwrites the generated folders only.
