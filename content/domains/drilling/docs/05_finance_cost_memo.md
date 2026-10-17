# MEMO — Cost per Foot: Finance Definition

From: Corporate Finance, Drilling Cost Control (R. Castellanos)
To: All cost reporting users
Date: 2024-04-02

Effective for all finance reporting from Q2 2024:

1. **Cost per foot = drilling cost excluding mobilisation ÷ footage drilled (MD, ft).**
2. Mobilisation is a one-off move cost and is capitalised separately; it must be **excluded**.
3. Data note: in `jobs`, `cost_usd` already *includes* mobilisation for **Apex Drilling** and **Kestrel Wireline**
   (their invoices are all-in). For every other contractor `cost_usd` is net of mobilisation, which is billed
   separately in `mobilisation_usd`. To get cost excluding mobilisation:
   `cost_usd - CASE WHEN contractor IN ('Apex Drilling','Kestrel Wireline') THEN mobilisation_usd ELSE 0 END`.
4. Drilling cost for a wellbore = all jobs on that wellbore (drilling contract and services).
5. Footage drilled per the Drilling Glossary (deepest MD reached − kickoff MD), in feet.
