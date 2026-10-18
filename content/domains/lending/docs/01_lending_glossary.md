# NorthStar Lending — Mortgage Glossary

Owner: Mortgage Operations. Last reviewed: 2024-02-12.

Plain definitions of the words used in pipeline, pricing and profitability reports.

- **Application**: a borrower's request for a loan, one row in `applications`. The application date (`app_date`) is the date the borrower submitted it.
- **Funded loan**: an application that has a row in `fundings`. The funded date is `fundings.funded_date`.
- **Rate lock**: a commitment to a borrower's interest rate for a set number of days (`lock_days`), ending on `expiry_date`.
- **Pull-through**: the share of **locked** loans that fund. Pull-through = funded loans ÷ loans with a rate lock. It is **not** funded ÷ all applications: unlocked applications are shoppers, not pipeline.
- **Cycle time**: days from the application date to the funded date (`funded_date - app_date`), funded loans only.
- **Margin (bps)**: revenue on funded loans as basis points of funded volume. See the Finance and Capital Markets memos for which costs come off.
- **Channel**: how the loan came in: Retail (our loan officers), Broker (third-party brokers) or Consumer Direct (online).
- **DTI (debt-to-income)**: used in underwriting, but DTI is not stored in the reporting tables. Ask Underwriting for the file.
- **Investor**: who bought the loan after funding (`fundings.investor`).
