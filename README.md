# AI Context Database

**A memory for what business data means.**

AI analytics tools rarely fail because the model can't write SQL. They fail because the model doesn't know what
the business means: that "downtime" counts only unplanned breakdowns, that the report day starts at 06:00, that
rig R-07's March reports are duplicated, or that Finance and Ops define "cost per foot" differently.

AI Context Database captures this meaning and keeps it current, in nine steps:

| # | Step | What happens |
|---|---|---|
| 1 | **Discover what you need** | A branching journey, one decision per screen: industry → parts of the business → the questions you'd ask (or your own, typed or spoken) → "same word, different meaning" for only the terms those questions hinge on (or "it depends on the report") → a summary of what was learned (with personas and an optional map) → on to the data. Saves `intent_profile.json`; pinned definitions become fragments. Non-energy domains are profiled, then run on the Ridgeline demo data. |
| 2 | **Sources & coverage** | Tables, documents, wiki export and a metrics YAML as cards behind an MCP-style connector; preview + coverage strip of priority terms; terms no source covers. |
| 3 | **Messiness report** | Generic checks (they never read the trap list): duplicates, unit mix, nulls, stale statuses, renamed values, re-sent rows, two documents disagreeing. |
| 4 | **Context extraction** | Documents → typed fragments (`definition`, `rule`, `mapping`, `value_set`, `exception`, `tribal_fact`, `learned_rule`) with source span, owner, trust grade A–F, confidence, section, lean text (accepted only if it answers the same questions and adds no claims), stored in three stores, plus links. |
| 5 | **Health check** | Conflicts tested by running both definitions on sample data; stale / too short / too long / orphan fragments; "here be dragons" tables; accept/reject; branch or prefer to resolve; health score + top 5 fixes. |
| 6 | **Routing & retrieval** | Classify (metric / lookup / rule check / fuzzy) → store + section → seeds from terms, vectors and full-text → glow spreads two hops along links, weighted by link strength and freshness → front-of-mind always included. Tokens sent vs "send everything". |
| 7 | **Answer, checks, "I don't know"** | SQL from the lit fragments, run read-only; permission, row-count and value-range checks; abstains with "did you mean X or Y?" when glow is too low or definitions conflict unresolved. |
| 8 | **Feedback & learning** | 👎 + hint → 3–8 SQL variants → keep the one that matches → learned rule (approval required); small mismatch = new version, big mismatch = branch with its own scope; links thicken/thin. |
| 9 | **Memory tiers & proof** | Two strengths (established × fresh) → front of mind / dormant / on probation / archived, with hysteresis; consolidation; the accuracy ladder, question × document heatmap, tier counts, hit rate. |

The demo company is **Ridgeline Energy**, a fictional drilling operator with synthetic data.

## Results (offline, deterministic)

Execution-based on the 56-question eval set (51 answerable + 5 unanswerable), through the real pipeline
(extract → retrieve → answer), recomputed by `npm run ladder`:

| Rung | Correct | |
|---|---|---|
| Schema only | 15/51 | 29% |
| + Glossary | 19/51 | 37% |
| + Reporting standard | 25/51 | 49% |
| + NPT manual | 32/51 | 63% |
| + Sensor guide | 37/51 | 73% |
| + Finance memo | 40/51 | 78% |
| **+ Ops memo (conflict)** | **39/51** | **76% — the dip** |
| Conflict resolved | 41/51 | 80% |
| + Wiki / Slack | 49/51 | 96% |
| + Well plans | 50/51 | 98% |
| + Learning (feedback) | 51/51 | 100% |

- Unanswerable questions: refused on every rung (0 guessed).
- 10 corrections on a thin context (glossary only): 19 → 34 of 51. The other 4 corrections could not be learned from a hint alone (an alarm threshold, the NPT % formula, a memo's cost rule). They stay flagged. That's the honest failure case.
- Tokens: about 160 sent per question vs about 4,000 to send every document. Lean text trims fragments by about 6% (modest, and only where the check passes).

## How answering works without an API key

With `ANTHROPIC_API_KEY` set, Claude writes the SQL from the lit fragments (structured output checked with zod,
cached system prompt, refusal fallbacks enabled). Claude also extracts fragments and rewords Step 1's
clarifying questions.

Without a key, everything still runs. Fragments carry structured payloads parsed from their source text (e.g.
`term.downtime {categories: [...]}`, `rule.report_day {start_hour: 6}`, `exception.metric_rigs {rigs, factor}`).
A semantic SQL compiler (`lib/engine/compile.ts`) applies only the fragments that retrieval lit for the
question. Missing context means it falls back to what a schema-only analyst would assume and records that
assumption. When it can't ground a question, it abstains. Accuracy therefore rises and falls with what the
context database actually knows; the ladder above is that mechanism, not a lookup of gold answers.

The offline extractor (`lib/engine/recognizers.ts`) is a recognizer library for the drilling domain: each
recognizer fires only if its statement appears in a loaded document, and parses the payload from the matched
span. It is domain-specific by design; the LLM path replaces it for other domains.

## Tech stack

- **Front end:** Next.js 14 (App Router), React, TypeScript, Tailwind CSS, zustand (synced to the server via `/api/state`), Fraunces + Inter via `next/font`
- **Back end:** Next.js API routes on Node.js, plus a privacy layer (`lib/privacy/scrub.ts`) that scrubs emails, phones, cards, IPs and people's names before any AI call
- **AI:** Anthropic Claude via the official SDK (default `claude-opus-5-5`), with zod-checked structured outputs, prompt caching and server-side refusal fallbacks; OpenAI speech-to-text for voice input
- **Access:** the login page is hidden for now. Every visitor goes straight in with their own guest workspace (`/api/auth/auto`). Admins and invitees sign in at `/login?admin=1`; set `REQUIRE_LOGIN=1` to bring the login page back. Guests together are capped at `GUEST_DAILY_TOTAL_USD` per day (default $5), on top of the $0.50 each.
- **Data and accounts:** Postgres (Neon in production, plain Postgres locally). Source data lives in schema `ridgeline`, the context database in schema `ctx`, and accounts, guests, profiles, usage and feedback in `public`. Signed session cookies (HMAC); invite-only accounts plus guest login; usage tracking with cost estimates, per-person spending limits (HTTP 402 when reached) and an admin dashboard.
- **Quality:** 334 Vitest tests, including real-Postgres service tests. 15 Playwright tests (Chromium) cover the nine-step walkthrough, steps unlocking as you go, keyboard discovery with Back, free-text domain finding, predict-then-reveal, phone width (no horizontal scroll), reduced motion and the invite flow.
- **Experience:** a guided journey (sidebar checkmarks, one "Next step" action per page, a "what to do here" line, empty states that say what's missing); a predict-then-reveal moment before the accuracy ladder; nothing conveyed by colour alone; visible keyboard focus; reduced motion respected; phone layouts checked

## Run it locally

```bash
npm install
cp .env.example .env.local        # set DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL/ADMIN_PASSWORD
npm run db:setup                  # create tables + seed synthetic Ridgeline data (~2s)
npm run ladder                    # precompute the accuracy ladder (~4s)
npm run dev                       # http://localhost:3000 — opens straight on Step 1 (admin: /login?admin=1)
```

Optional: `ANTHROPIC_API_KEY` (Claude), `OPENAI_API_KEY` (voice input), `LIMIT_USER_USD`, `LIMIT_GUEST_USD`.

### Tests

```bash
createdb ctxdb_test                # or set TEST_DATABASE_URL
npm test                           # vitest (migrates + seeds the test DB itself)
npm run build && scripts/serve.sh  # production server on :3100
E2E_BASE_URL=http://localhost:3100 npm run e2e
# If Playwright's bundled Chromium isn't installed: PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome
```

`npm run eval` checks the eval set: gold must score 100%, and the schema-only reference must differ from gold
exactly on the questions that need a document.

## Deploy (Vercel + Neon)

1. Create a Neon database. Set `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (plus the optional keys) in Vercel.
2. Seed once from your machine: `DATABASE_URL=<neon url> npm run db:setup && npm run ladder`.
3. Deploy. `vercel-build` runs the idempotent migration before `next build`.

Long routes (`/api/ladder`, `/api/context`) declare `maxDuration`; the ladder is precomputed and only recomputed on demand.

If the app shows an error or lands on **/setup**, that page lists what is missing (database URL, `SESSION_SECRET`, tables, seed data) and how to fix each.

## Repo layout

```
app/                    pages (overview, steps/1–9, login, admin) and API routes
components/             UI: shell, intent map, glow graph, charts, scenes, icons, voice button
lib/
  sim/                  seeded generator + the 8 planted traps + Postgres seeding
  engine/               intent, sources, messiness, recognizers, extract, lean, store,
                        router, retrieve, compile, answer, health, learn, tiers, ladder
  ai/                   Claude (zod + caching + metering) and speech-to-text
  auth/ privacy/ usage/ db/
  services.ts           what the API routes call (tested directly against Postgres)
content/
  domains/drilling/     domain_pack.yaml, rules.yaml (traps), docs/ (8 documents + metrics YAML)
  domains/lending|sales light packs for domain detection
  eval/questions.yaml   56 questions with gold SQL (Postgres)
tests/                  vitest      e2e/  playwright
```

## Planted traps

1. Rig R-07's March daily reports are duplicated.
2. R-03 and R-11 report depth in metres.
3. A NULL `events.responsible_party` means "under review".
4. The latest sensor reading is the highest `(snap_ts, snap_key)`, even if NULL.
5. `Eagle North` was renamed `EN-Block` on 2024-07-01.
6. `jobs.cost_usd` includes mobilisation for Apex Drilling and Kestrel Wireline only.
7. `wells.status = 'Drilling'` is stale with no report in 60+ days.
8. The report day runs 06:00–06:00.

## Inspiration

The three domains are inspired by use cases WisdomAI describes publicly: drilling operations (the energy /
ConocoPhillips case study), mortgage lender analytics (Blend) and B2B sales pipeline (Descope). All company
names, people, data and documents here are invented.
