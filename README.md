# AI Context Database

**A memory for what business data means.**

AI analytics tools rarely fail because the model can't write SQL. They fail because the model doesn't know what
the business means: that "downtime" counts only unplanned breakdowns, that the report day starts at 06:00, that
rig R-07's March reports are duplicated, or that Finance and Ops define "cost per foot" differently.

AI Context Database is a working prototype of a context memory that captures this meaning and keeps it current.
It learns what a team needs interactively, connects to their sources, reports where they are messy, and (next)
turns documents and data into small typed *fragments* with a source, owner, trust grade and timestamp that are
retrieved, checked, corrected and tiered over time.

The demo runs on synthetic data for **Ridgeline Energy**, a fictional drilling operator.

## Status

| Step | | |
|---|---|---|
| 1 · Teach me what you need | ✅ | swipe deck, ambiguity pins, personas, live intent map, `intent_profile.json` |
| 2 · Connect sources & coverage | ✅ | MCP-style connector, previews, per-source coverage strip, uncovered terms |
| 3 · Messiness report | ✅ | duplicates, unit mix, nulls, stale statuses, renamed values, re-sent rows, doc term clash |
| 4 · Context extraction | 🔜 | fragments + lean text + three stores |
| 5 · Health check | 🔜 | |
| 6 · Routing & spreading retrieval | 🔜 | |
| 7 · Answer, checks, abstain | 🔜 | |
| 8 · Feedback & learning | 🔜 | |
| 9 · Memory tiers & the ladder | 🔜 | |

Week 1 of the build plan is done: domain pack, generator with planted traps, 8 documents, eval set, schema-only
baseline, and the Step 1–3 screens.

## Quick start

```bash
pip install -r requirements.txt
python -m data.generator                 # -> data/output/ridgeline.duckdb (fixed seed, ~2s)
python -m eval.runner --predictor naive  # schema-only baseline
streamlit run app/streamlit_app.py
pytest -q
```

The app generates the database on first run if it is missing.

**LLM.** Set `ANTHROPIC_API_KEY` to enable the LLM (default model `claude-opus-5-5`, override with
`CONTEXT_DB_MODEL`). Without a key everything runs in offline mode with deterministic fallbacks. The LLM never
invents domain knowledge: in Step 1 it only rephrases the ambiguity questions in the team's own words.

## Baseline (schema only)

Execution-based: predicted and gold SQL both run on DuckDB, and their result sets are compared unordered, with
numbers rounded to 2 dp.

| | |
|---|---|
| Answerable questions correct | **15 / 51 (29%)** |
| Unanswerable questions | guessed 5 / 5, abstained 0 |
| Questions that need no document | 15 / 15 |
| Questions that need any document | 0 / 36 |

Every question that depends on a document fails without it. That gap is what the context database has to close,
and the ladder in Step 9 will show it closing one document at a time.

> **Note on the offline baseline.** With no API key, `--predictor naive` uses each question's `naive_sql`: the
> query a careful analyst writes from the schema alone. A test checks that it matches gold exactly when
> `needs_docs` is empty and differs whenever a document is required. `--predictor llm` runs the same evaluation
> with a schema-only LLM prompt.

## The synthetic world

`data/generator.py` simulates 12 rigs drilling 56 wells (72 wellbores) in the USA, Canada, Norway and Argentina
from Jan to Sep 2024: about 2.9k daily reports, 1.7k events, 95k sensor readings, plus jobs, bit runs,
maintenance and locations. `data/traps.py` then plants eight traps, each documented in
`domains/drilling/rules.yaml` with a detection query:

1. Rig R-07's March daily reports are duplicated.
2. R-03 and R-11 report depth in metres; all other rigs report in feet.
3. A NULL `events.responsible_party` means "under review", not "operator".
4. The latest sensor reading is the highest `(snap_ts, snap_key)`, even when its value is NULL.
5. The field `Eagle North` was renamed `EN-Block` on 2024-07-01.
6. `jobs.cost_usd` includes mobilisation for Apex Drilling and Kestrel Wireline only.
7. `wells.status = 'Drilling'` is stale for wells with no report in 60+ days.
8. The report day runs 06:00–06:00, not midnight to midnight.

The documents in `domains/drilling/docs/` explain these traps in the scattered, partial way real documents do. One
pair deliberately conflicts: the Finance memo says cost per foot *excludes* mobilisation, and the Ops memo says it
*includes* it. The Step 3 messiness checks are generic (they never read `rules.yaml`) and find all seven traps
that show up in the data, plus the conflict between the documents.

## Repo layout

```
domains/      drilling/ (domain_pack.yaml, rules.yaml, docs/), lending/, sales/ (light packs for domain detection)
data/         generator.py, traps.py, output/
eval/         questions.yaml (56 questions), runner.py
context_db/
  intent.py     Step 1  swipe deck, ambiguity questions, personas, intent map, profile
  sources.py    Step 2  MCP-style connector, preview, coverage
  messiness.py  Step 3  table checks + cross-document term clash
  llm.py        optional LLM wrapper (offline-safe)
app/          streamlit_app.py (one page per step)
runs/         baseline results, intent profile
tests/        pytest suite (data, eval, intent, sources/messiness, app smoke test)
```

## Inspiration

The three domains are inspired by use cases that WisdomAI describes publicly: drilling operations (the
energy / ConocoPhillips case study), mortgage lender analytics (Blend) and B2B sales pipeline (Descope). All
company names, people, data and documents in this repository are invented.
