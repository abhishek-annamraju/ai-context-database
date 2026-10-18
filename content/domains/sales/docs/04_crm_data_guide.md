# CRM Data Handling Guide

Owner: Data Platform. Date: 2024-03-11.

## 1. APAC reps on the legacy CPQ

1.1 The APAC team (**SR-129**, **SR-130**, **SR-131**, **SR-132**) still quotes from the legacy CPQ.
1.2 Its sync writes `deals.amount_usd` in **thousands of dollars**: 41.5 means $41,500. Multiply amounts for SR-129, SR-130, SR-131 and SR-132 by **1000**.
1.3 `services_usd` and every `quotes` amount are in dollars for everyone.

## 2. Source

2.1 A NULL `deals.source` means attribution is **still under review** by Marketing Ops. Report it as `Unattributed`, never as Sales.
