# Encompass custom fields we read

| Field ID | Name | Notes |
|---|---|---|
| CX.CHANNEL | Origination channel | "Wholesale" was renamed **Broker** on 2024-04-01; older loans still carry the old value |
| CX.WITHDRAW.RSN | Withdraw reason | Free text before July, picklist after |
| CX.LOCK.SEQ | Lock sequence | Relocks create a new sequence; only the latest counts |
| 1109 | Loan amount | Base loan amount, excludes financed MI |
