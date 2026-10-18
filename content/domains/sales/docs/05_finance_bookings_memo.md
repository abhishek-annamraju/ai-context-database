# MEMO — Bookings: Finance Definition

From: Corporate Finance (L. Moreau)
To: All bookings reporting users
Date: 2024-04-15

Effective for all finance and board reporting from Q2 FY2025:

1. **Bookings** are won deals, counted on their close date.
2. **Bookings excludes services: ARR only.** Services are one-time revenue and are reported separately.
3. Data note: for deals sold by the **Strategic** team, `amount_usd` already *includes* services (their contracts are bundled). For every other team `amount_usd` is subscription only and services sit in `services_usd`. ARR booked:
   `amount_usd - CASE WHEN team = 'Strategic' THEN services_usd ELSE 0 END` (team from `reps`).
