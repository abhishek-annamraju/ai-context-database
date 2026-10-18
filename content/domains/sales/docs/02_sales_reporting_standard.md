# Sales Reporting Standard

Owner: Revenue Operations. Effective: 2024-02-01. Version 2.1, 2024-02-01.

## 1. Fiscal calendar

1.1 Keyline's **fiscal year starts on 1 February**. FY2025 runs from 2024-02-01 to 2025-01-31.
1.2 **Quarters in all sales reporting are fiscal quarters**: Q1 = February–April, Q2 = May–July, Q3 = August–October, Q4 = November–January. "Q2" without a year means Q2 of FY2025 (May–July 2024).

## 2. Counting deals

2.1 A deal is one account, one rep, one created date. Count **distinct (account_id, rep_id, created_date)**, not rows: migrations can load the same deal twice under a new `deal_id`.
2.2 Reports are as of the **2024-09-30** data snapshot.

## 3. Amounts

3.1 All amounts are reported in **US dollars**.
