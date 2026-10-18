# CPQ Quote Guide

Owner: Deal Desk. Effective: 2024-01-10.

## 1. How quotes are recorded

1.1 Every change to a quote is written as a **new version row** in `quotes` with the same `quote_id` and a higher `quote_version`: a revision, a signature, an amendment, a decline.
1.2 Older versions are never updated. A superseded version can still say `Sent` or `Signed`.
1.3 The **current quote** is the row with the **highest `quote_version`** for each `quote_id`. Read status, price and discount only from it.

## 2. Status

2.1 `Sent`: waiting for the customer's signature. `Signed`: accepted. `Declined`: the deal was lost.
2.2 An amendment after signature is a new `Signed` version; only the latest one is the contract.
