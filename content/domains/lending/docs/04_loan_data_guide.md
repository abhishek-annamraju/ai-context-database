# Loan Data Handling Guide

Owner: Data Platform. Date: 2024-03-04.

## 1. Legacy LOS branches

1.1 Lakeside (**B-07**) and Columbus (**B-08**) joined from Prairie Home Loans in 2023 and still run the legacy loan origination system.
1.2 That system records `applications.loan_amount` in **thousands of dollars**: 412.5 means $412,500. Multiply B-07 and B-08 loan amounts by **1000** before any sum, average or comparison.
1.3 `fundings.funded_amount` is in dollars for every branch.

## 2. Investors

2.1 A NULL `fundings.investor` means the loan was **held in portfolio** (not sold). Report it as `Portfolio`, never drop it.

## 3. Credit fields

3.1 `fico` is the qualifying score; `ltv` is a percentage (78.5 = 78.5%).
