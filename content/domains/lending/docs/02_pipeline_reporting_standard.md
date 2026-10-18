# Pipeline Reporting Standard

Owner: Operations Excellence. Effective: 2024-01-02. Version 3.0, 2024-01-02.

## 1. Business day

1.1 NorthStar runs on **US Eastern time**. Milestone timestamps (`milestones.entered_ts`) are stored in **UTC**.
1.2 The **business day** of a milestone is its timestamp converted to Eastern time. For 2024 reporting use a fixed offset: business day = `(entered_ts - INTERVAL '5 hours')::date`. A loan that enters Underwriting at 01:30 UTC belongs to the previous business day.
1.3 `applications.app_date` is already a business date.

## 2. Counting applications

2.1 An application is one borrower on one application date. Count **distinct (borrower_ref, app_date)**, not rows: feeds from partners can repeat a submission under a new `app_id`.
2.2 Pipeline snapshots are taken as of **2024-09-30** (the data snapshot date for this reporting period).

## 3. Amounts

3.1 Loan amounts are reported in **US dollars**. Every report states amounts in dollars, not thousands.

## 4. Milestones

4.1 The pipeline milestones, in order: Application, Processing, Underwriting, Conditional Approval, Clear to Close, Funded. A withdrawn or denied loan gets a final `Withdrawn` or `Denied` milestone.
