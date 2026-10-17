# MEMO — Cost per Foot for Operations Reviews

From: Operations Management (D. Mbeki, Ops Manager — Americas & Argentina)
To: Rig superintendents, drilling engineers
Date: 2024-06-18

For weekly ops reviews and rig benchmarking we track the **full cost to put hole in the ground**:

1. **Cost per foot = total well cost *including* mobilisation ÷ footage drilled.** Rig moves are part of how well we
   operate, so they stay in.
2. Use every job on the wellbore. Make sure mobilisation is counted exactly once: add `mobilisation_usd` for
   contractors that bill it separately; Apex Drilling and Kestrel Wireline already include it in `cost_usd`.
3. Footage is MD in feet, as everywhere else.

(Yes, this differs from the Finance number. Ops reviews use this one.)
