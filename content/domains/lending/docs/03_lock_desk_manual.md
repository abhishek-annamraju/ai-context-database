# Lock Desk Manual

Owner: Capital Markets (Lock Desk). Effective: 2024-01-15.

## 1. How locks are recorded

1.1 Every change to a lock is written as a **new version row** in `rate_locks` with the same `lock_id` and a higher `lock_seq`: an extension, a cancellation, a close at funding, an expiry.
1.2 Older versions are never updated. A superseded row can still say `Locked`.
1.3 The **current lock** is the row with the **highest `lock_seq`** for each `lock_id`. Never read status or expiry from any other row.

## 2. Lock status

2.1 `Locked`: the rate is protected until `expiry_date`.
2.2 `Closed`: the loan funded on this lock. `Cancelled`: the application was withdrawn or denied. `Expired`: the lock ran out.
2.3 A lock is **expiring** in a window when its current version is `Locked` and its `expiry_date` falls in that window.

## 3. Extensions

3.1 An extension adds 15 days to the expiry and is recorded as a new version (see 1.1).
