# Pub/Sub subscriptions

| Topic | Subscriber | Replay |
|---|---|---|
| /data/OpportunityChangeEvent | keyline-cdc-consumer | 72 h |
| /data/QuoteChangeEvent | keyline-cdc-consumer | 72 h |

Events land in `stage_history` within ~5 s.
