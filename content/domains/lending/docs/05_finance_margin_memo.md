# MEMO — Loan Margin: Finance Definition

From: Corporate Finance (M. Okafor)
To: All profitability reporting users
Date: 2024-04-08

Effective for all finance reporting from Q2 2024:

1. **Revenue** on a funded loan = gain on sale + fee income.
2. Data note: for loans sold to **Atlas Capital** and **Pinecrest Funding**, `gain_on_sale_usd` already *includes* the fee income (their purchase price is all-in). For every other investor and for portfolio loans, fees are only in `fee_income_usd`. Revenue:
   `gain_on_sale_usd + CASE WHEN investor IN ('Atlas Capital','Pinecrest Funding') THEN 0 ELSE fee_income_usd END`.
3. **Loan margin includes origination cost: net margin = revenue minus `orig_cost_usd`, in basis points of funded amount.**
4. Margins are volume-weighted: SUM(net) / SUM(funded_amount) × 10,000. Never average per-loan basis points.
