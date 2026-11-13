# AI Context Database

**A memory for what business data means.**

AI analytics tools rarely fail because the model can't write SQL. They fail because the model doesn't know what
the business means: that "downtime" counts only unplanned breakdowns, that the report day starts at 06:00, that
rig R-07's March reports are duplicated, or that Finance and Ops define "cost per foot" differently.

AI Context Database captures this meaning and keeps it current, in eight steps:

| # | Step | What happens |
|---|---|---|
| 1 | **Discover what you need** | A branching journey, one decision per screen: industry → parts of the business → the questions you'd ask (or your own, typed or spoken) → "same word, different meaning" for only the terms those questions hinge on (or "it depends on the report") → a summary (refine it by chatting with Wis) → on to the context database. The industry picked here decides whose data the later steps run on. |
| 2 | **Context database** | The structure of what the AI needs to know, drafted from the industry template and Step 1 (not from documents): concepts and alternative meanings, document classes and sections, entities and ID patterns, standard fields and units, rules and policies, metrics and dependencies, processes, roles. Every item records its origin and has editable dimensions (meaning, alternatives, scope, importance, evidence, time, relationships, usage, history). Wis proposes changes; people accept them. Readiness findings (blockers, warnings, notes), approval with acknowledged warnings, versions with diff and restore, YAML/JSON import with a preview, template updates. Later steps use the draft and say so until a version is approved. |
| 3 | **Connect sources** | The systems the data lives in (warehouse, business apps, live historians, ERP/CRM, drives, Slack, GitHub, S3, local files), each with its own connector and hundreds of browsable files and tables; how the sources fill the context database. |
| 4 | **Tag & extract information** | Documents → typed fragments (tags) with source span, owner, trust grade, confidence, lean text, links; each is filed under a context database item, and what the database lacks becomes a proposal. Ten extraction KPIs (documents, structured data, fragments, entities, relationships, traceability, validation, rules & metrics, lean text, question coverage) and a knowledge graph you explore from one item outward: search or a suggestion, expand and collapse on purpose, follow a relationship with its evidence, a trail back, filters, and a list view of every relationship. |
| 5 | **Messiness, health & readiness** | One score for how ready the context database is to answer, built from six parts you can act on: your questions covered, data and extraction issues resolved, conflicting definitions settled, tables explained, extracted knowledge in good shape, and an approved version. Generic checks (they never read the trap list) are grouped into clusters: duplicates, unit mix, gaps, stale statuses, renamed values, re-sent rows, two documents disagreeing, the database's ID patterns, units and field standards, and extraction problems (passages too small or cut, low-confidence reads, uncertain document classes). A root-cause view shows which tags are unreliable because of which problem. Every issue is explained in plain English and resolved one at a time, by you or by Wis, with a record of what was done. The Health tab tests conflicts by running both definitions on sample data (branch or prefer), and lists passages too long to send, unlinked or stale knowledge, tables with no context and learned rules to review. |
| 6 | **Retrieval & answer** | Two tabs. Routing and glow-spreading retrieval; then SQL from the lit fragments, run read-only and checked, or "I don't know" when context is thin or conflicting. Answers list the model entries they used. |
| 7 | **Learning & memory** | Two tabs. 👎 + hint → SQL variants → learned rule (approval required, and it becomes a model proposal); memory tiers, consolidation, the accuracy ladder and heatmap. |
| 8 | **Review & launch** | Final readiness: approved model version, conflicts, answers tried, memory consolidated, accuracy, known limitations, owners and approvals; mark the workspace ready. |

**`/arintra-demo`** is a concept demo of context-aware medical coding, played like the other demos: "Context-Aware Medical Coding: How a Hospital's Own Knowledge Makes AI Coding Safe and Accurate". Everything is synthetic: Lakeview Regional Health, Summit Health Plan, Dr. Meera Rao and her patient Ravi Kumar. Eight steps:
1. Connect 5 sources: EHR records, a coder work log, billing and denials, payer policy, and CMS-style rules.
2. Remove patient identity first, based on the HIPAA Safe Harbor list, with a second pass and a human approval.
3. Turn rows into knowledge cards: AI suggests, a human approves, and conflicts follow payer contract, then CMS, then hospital policy, then learned patterns.
4. Keep it current with simulated updates: versions with effective dates, impact, stale flags and sign-off.
5. Code Ravi's visit with a generic AI and with context, side by side, with an audit trail for every code.
6. A confidence gate with a threshold slider and a coder view.
7. Feedback loops with guardrails.
8. A summary with demo counts only.

The data lives in `content/arintra/lakeview/` (edit it and rebuild), the logic in `lib/demos/arintra/`, and the screens in `components/arintra-demo/`. Every "AI" output is worked out at build time by plain rules, so the page never calls an AI service.

**`/show-ui-flaws`** is a design review to hand to a designer: every page of the 8-step journey on real screenshots. Each page opens with a squint test (the screen blurred), a five-second test and a declutter count; then its flaws come one at a time, each a hand-drawn mark with the rest dimmed, what's wrong, a one-line fix, a severity and the design principle it breaks (Hick's law, Fitts's law, smart defaults and so on). Next moves to the next flaw, and past a page's last flaw the next page slides in. A filter shows only one principle's flaws, and every flaw has its own link (`#discover-areas-2`). It's public and hidden from search, and the live pages are untouched. The screens come from a scripted run: `npm run ui-flaws:shots` against a running offline build writes `public/ui-flaws/` and `lib/uiFlaws/shots.json`; the review itself is `lib/uiFlaws/flaws.ts`.

**`/admin/visitors`** lists everyone who opened the site, by IP address: location (on Vercel), visits, time on site, pages, browser, first and last seen, the latest visits, and a CSV download. It's unlocked with the key in `VISITS_KEY` (or by an admin account) and needs no sign-in. Each page view is a small beacon; visits are kept for 90 days. IP addresses are personal data in many places, so say on the site that visits are logged.
- **Time on each page, with no login:** each page view gets a random id, and each browser tab a random session id (kept in `sessionStorage`, no cookie). While the page is open it sends a small "still here" signal every 15 seconds (every 60 in a background tab), and a last one when the tab closes or the visitor moves to another page (`lib/client/track.ts`, `/api/visit/ping`). Time counts only while the page is in view. Each visit shows how it stands: on the page now, open in a background tab, went to another page, closed the tab or left, or no signal since a time.
- **Demo videos:** `/demo`, `/procurement-demo` and `/revenue-gtm-demo` report which step is on screen and whether it is playing, so the admin page shows how long each demo was watched, how far it got, and each step's time in the order reached.
- **Sessions:** one row per browser tab: its pages in order, the time in view, and how the last one stands.
- **Older visits:** anything recorded before this was added has no timing, and shows as "Not available".

**`/demo`** is a public walkthrough that plays like a video: real screenshots of every page with a moving cursor, clicks, typing, spotlights and zoom, subtitles on the screen saying where to click and what to fill in, and each page's features and benefits. About four and a half minutes on one screen with no scrolling: chapters, a scrubber, speed, keyboard control (Space, ←, →) and `#step-N` deep links. The screenshots come from a scripted run: `npm run demo:shots` against a running offline build (rerun it after UI changes).

**`/procurement-demo`** shows the context database working for a procurement team, played like `/demo` but on live screens instead of screenshots. The sample company is Acme Foods Pvt Ltd, a fictional mid-size Indian food manufacturer, with 11 synthetic documents in `content/procurement/acme-foods/`: annual procurement plan, procurement and payment-terms policies, three past RFQs with results, two supplier contracts, scorecards for five suppliers (one failed its last audit), 12 months of prices for three items and recent invoices. "Start Demo" plays it; no upload or sign-in is needed.
- **Steps:** the app's eight steps, each with a title card as in `/demo`. Steps 1 and 2 are procurement needs and the knowledge model. Steps 3 to 8 carry the app's own names and show what those pages do on Acme Foods' data:
  - **Sources:** six systems with their connectors; open one to see a contract clause, or the price feed as a table.
  - **Tag & extract:** Extract, ten KPIs, each document with the facts learned from it, and the knowledge graph.
  - **Health & readiness:** one readiness score; resolve an issue with AI; settle a conflicting value.
  - **Retrieval & answer:** the RFx and negotiation side-by-side (below).
  - **Learning & memory:** a buyer's correction becomes a rule the next draft uses.
  - **Review & launch.**
- **Step 6, Retrieval & answer:** the same request drafted twice, side by side and typed out live: by a generic assistant, and with company knowledge. It covers RFx creation and negotiation prep.
  - Every line the knowledge changed carries a tag and its sources, and any source opens the exact passage.
  - Both drafts get a company-fit score from the same ten rule-based checks (for example 3/10 against 9/10).
  - Where the documents run out, the draft says "I don't know" instead of guessing.
- **Getting around:** "Skip to Step 6" goes straight to the comparison. The examples, or a request you type, are drafted on the spot.
- **How it runs:** facts are found with the app's own retrieval engine (`lib/engine/retrieve.ts`), and drafts are put together from those facts by rules (`lib/procurement/`). It runs in the browser, needs no API key and costs nothing to run.

**`/revenue-gtm-demo`** is a context layer for sales and revenue teams. The assistant is the **Revenue Context Assistant**. The company is Keyline Identity (fictional) in its Q3 forecast week, as of 24 September 2025. There are 11 typed seed sources in `lib/demos/revenue/data/`:
- CRM: 24 opportunities and 12 accounts.
- Conversations: 10 call transcripts, 10 email threads and 25 Slack messages.
- Finance: invoices, the bookings ledger, approved discounts and dated FX rates.
- Contracts: 6 contracts, two of them with ramps.
- Product usage: 12 weeks.
- Forecast calls: two weeks of submissions.
- The playbook with its approval matrix, and a glossary with competing definitions.

It plays like `/procurement-demo`: "Start Demo", a title card per step, then live screens where a cursor clicks and types while subtitles explain. There is a scrubber, speed control, keyboard control and `#step-N` links. "Skip to Step 6" goes straight to the comparison. Pause anywhere to use the screens yourself: pick a skill, a role, a surface or a question. The page needs no sign-in, upload or API key.
- **Traps:** ten traps are planted, T1 to T10, and stored in `traps.ts`. Each has a plain-rule detector, and the tests remove each trap to check that its detector goes quiet. They cover close dates, an unapproved discount, a Commit deal with no economic buyer, duplicates, ARR against bookings, stale fields, a usage drop behind green health, currencies added as dollars, forecast against CRM, and a contract ramp.
- **Steps:** the app's eight steps, run on this data. Steps 2 to 5 are laid out like the app's own pages for those steps (the ones `/demo` walks through).
  - **Discover:** pick a persona, and a meaning for ARR, Commit and bookings.
  - **Context database:** the app's six areas, each with what needs attention; a review deck that keeps or sets aside the playbook's rules card by card; the model map with the most connected accounts and people; and the review, where the ARR blocker is settled for now (both meanings kept) and version 1 is approved.
  - **Sources:** nine systems, grouped and connected as on the app's Step 3, and what no source supplies (with its owner). Open a system to see what's inside: the call recorder opens on the Orbitline call. Emails, calls and Slack go through the PII scrubber first, so removed details show as `[phone]` or `[email]`; the stale playbook is flagged.
  - **Tag & extract:** pick sources and press Extract, then the app's ten extraction KPIs, fragments filed under the six areas with their exact words and trust grade, and a knowledge graph search: "Halcyon" lands on the deal entered three times, with its duplicates.
  - **Health & readiness:** one readiness score and its weighted parts, the 10 traps clustered by kind, one trap opened with its evidence and the ways to resolve it ("Resolve with AI" applies the playbook's fix to each, and the score rises), and the conflicting definitions tested on the data ($270,000 or $335,000 of new ARR).
  - **Retrieval & answer:** both answers write themselves live, side by side, for four skills: by a generic assistant that sees CRM fields only, and grounded in every source. The skills are forecast call prep, a deal risk brief, a renewal brief and a QBR summary. `checks.ts` scores both with the same 10 checks: generic 2/10, grounded 10/10, all computed. This step also has:
    - each persona's four questions, graded against expected outcomes;
    - what changed since last week;
    - the four "I don't know" cases, each naming what is missing and who owns it;
    - Web, Slack, email, mobile and voice previews;
    - a view-as toggle: a rep sees only their own deals, discount detail is shown to Finance and the deal owner, and a rep asking about another rep's deal is politely refused.
  - **Learning & memory:** a thumbs-down and a hint ("ARR = finance definition") become a rule once its owner approves it. Accuracy on the 24-question set is measured again: 4% with CRM fields only, 92% with context (the other two are a safe "I don't know"), and 100% after learning.
  - **Review & launch:** the metrics panel, the checks, the honest gaps, and an export made in the browser.
- **One player for both demos:** the player (`components/demo-player/`, timing in `lib/demos/player.ts`) is shared by `/procurement-demo` and `/revenue-gtm-demo`. Each demo brings its own timeline (`lib/procurement/script.ts`, `lib/demos/revenue/script.ts`) and screens. The numbers the revenue captions quote (PII removed, scores, accuracy, readiness) are worked out at build time from the same code the screens use.
- **How it runs:** every record becomes a cited passage, and passages are found with the app's retrieval engine. The answers come from rules in `lib/demos/revenue/` (`offlineCompiler.ts`, `skills.ts`), and every line cites a passage, with its source id, a quote and a date.
  - With `ANTHROPIC_API_KEY` set, a "Live AI" toggle appears. It rewords the same answer on the server (`/api/revenue-demo/live`) with the same lines and citations. Any line that loses a number is kept as it was. Calls are metered and capped per person.

Every step (and the Overview) has a "Why this step?" tutorial. It opens by itself every time you open the step, until you turn tips off (saved to your account), and any time from the ⓘ in the sidebar or next to the step number: a bright card with a badge, a headline, three things the step does, and the context-first approach next to a conventional retrieval-first (RAG) workflow.

Old addresses (`/steps/health`, `/steps/retrieval`, `/steps/answer`, `/steps/learning`, `/steps/memory`) redirect to the matching tab.

Each industry in Step 1 has its own fictional company with synthetic data, eight documents, eight planted traps and an eval set:

| Industry | Company | Postgres schema | Data | Eval set |
|---|---|---|---|---|
| Energy & Operations | **Ridgeline Energy** (drilling) | `ridgeline` | 10 tables: rigs, wells, wellbores, daily reports, events, bit runs, sensor readings, jobs, … | 51 answerable + 5 unanswerable |
| Financial Services | **NorthStar Lending** (mortgages) | `northstar` | 6 tables: branches, loan officers, applications, rate locks, milestones, fundings | 41 + 5 |
| B2B Sales & Identity | **Keyline Identity** (identity security) | `keyline` | 5 tables: reps, accounts, deals, stage history, quotes | 35 + 5 |

Picking a different industry in Step 1 switches the workspace to that company's data and starts a fresh context database. Ridgeline stays the default. "Something else" suggests the closest of the three.

## Results (offline, deterministic)

Each ladder is scored by running the SQL on the real pipeline (extract → retrieve → answer) and is recomputed by `npm run ladder`.
Ridgeline uses the 56-question eval set (51 answerable + 5 unanswerable):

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

The other two industries tell the same story with their own documents:

| Rung | NorthStar Lending (41) | Keyline Identity (35) |
|---|---|---|
| Schema only | 8 | 5 |
| + Glossary | 11 | 8 |
| + Reporting standard | 18 | 15 |
| + Lock desk manual / CPQ quote guide | 22 | 18 |
| + Data guide | 28 | 23 |
| + Finance memo | 35 | 28 |
| **+ Second memo (conflict)** | **32** (Capital Markets defines *loan margin* gross) | **25** (Sales comp defines *bookings* with services) |
| Conflict resolved | 35 | 28 |
| + Wiki / Slack | 39 | 33 |
| + Branch plan / Quota plan | 41 | 35 |

They never guess on unanswerable questions either. In both, the plan documents already bring the ladder to 100%, so the learning rung adds nothing. The "10 corrections on a thin context" experiment still lifts 11 → 18 (lending) and 8 → 12 (sales).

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

The offline extractor is a recognizer library per industry (`lib/engine/recognizers.ts` for drilling,
`lib/domains/<industry>/recognizers.ts` for the others). Each recognizer fires only if its statement appears in a
loaded document, and parses the payload from the matched span. Each industry also has its own semantic compiler
(`lib/domains/<industry>/compile.ts`). `lib/domains/index.ts` is the registry that the generic engine asks for these
domain-specific parts: schema, recognizers, compiler, routing words, learnable rules, health-check probes and the
ladder plan. With an API key, Claude extracts and writes SQL for any of them.

## Tech stack

- **Front end:** Next.js 14 (App Router), React, TypeScript, Tailwind CSS, zustand (synced to the server via `/api/state`), Fraunces + Inter via `next/font`
- **Design tokens:** every color lives in `lib/theme.ts` (soft white and pale blue surfaces, indigo actions, violet highlights, cyan accents). Tailwind, the global CSS and the SVG charts all read from it, so the palette changes in one place.
- **Back end:** Next.js API routes on Node.js, plus a privacy layer (`lib/privacy/scrub.ts`) that scrubs emails, phones, cards, IPs and people's names before any AI call
- **AI:** Anthropic Claude via the official SDK (default `claude-opus-5-5`), with zod-checked structured outputs, prompt caching and server-side refusal fallbacks; OpenAI speech-to-text for voice input
- **Access:** the login page is hidden for now. Every visitor goes straight in with their own guest workspace (`/api/auth/auto`). Admins and invitees sign in at `/login?admin=1`; set `REQUIRE_LOGIN=1` to bring the login page back. Guests together are capped at `GUEST_DAILY_TOTAL_USD` per day (default $5), on top of the $0.50 each.
- **Data and accounts:** Postgres (Neon in production, plain Postgres locally). Source data lives in schema `ridgeline`, the context database in schema `ctx`, and accounts, guests, profiles, usage and feedback in `public`. Signed session cookies (HMAC); invite-only accounts plus guest login; usage tracking with cost estimates, per-person spending limits (HTTP 402 when reached) and an admin dashboard.
- **Quality:** 360 Vitest tests, including real-Postgres service tests and per-industry checks: gold SQL, traps, recognizers, compiler, messiness and ladder. 20 Playwright tests (Chromium) cover the eight-step walkthrough, steps unlocking as you go, keyboard discovery with Back, a full NorthStar Lending run, free-text domain finding, predict-then-reveal, phone width on every step (no horizontal scroll), reduced motion and the invite flow.
- **Experience:** a guided journey (sidebar checkmarks, one "Next step" action per page, a "what to do here" line, empty states that say what's missing); a predict-then-reveal moment before the accuracy ladder; nothing conveyed by colour alone; visible keyboard focus; reduced motion respected; phone layouts checked

## Run it locally

```bash
npm install
cp .env.example .env.local        # set DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL/ADMIN_PASSWORD
npm run db:setup                  # create tables + seed all three companies' synthetic data (~5s)
npm run ladder                    # precompute the accuracy ladder for each industry (~10s)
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

`npm run eval` checks every industry's eval set: gold must score 100%, and the schema-only reference must differ
from gold exactly on the questions that need a document.

## Deploy (Vercel + Neon)

1. Create a Neon database. Set `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (plus the optional keys) in Vercel.
2. Seed once from your machine: `DATABASE_URL=<neon url> npm run db:setup && npm run ladder` (all three industries).
3. Deploy. `vercel-build` runs the idempotent migration before `next build`.

Long routes (`/api/ladder`, `/api/context`) declare `maxDuration`; the ladder is precomputed and only recomputed on demand.

If the app shows an error or lands on **/setup**, that page lists what is missing (database URL, `SESSION_SECRET`, tables, seed data) and how to fix each.

## Repo layout

```
app/                    pages (overview, steps/1–9, login, admin) and API routes
components/             UI: shell, intent map, glow graph, charts, scenes, icons, voice button
lib/
  sim/                  Ridgeline generator + its 8 traps, shared schema loader, seeding for all industries
  domains/              registry + lending/ and sales/: generator with traps, recognizers, compiler
  engine/               intent, sources, messiness, recognizers, extract, lean, store,
                        router, retrieve, compile, answer, health, learn, tiers, ladder
  model/                Step 2 context database: types, seed, actions, readiness, evidence,
                        import/export, service (versions, proposals, approval), downstream hooks
  ai/                   Claude (zod + caching + metering) and speech-to-text
  auth/ privacy/ usage/ db/
  procurement/          /procurement-demo: Acme Foods facts with source spans, retrieval, request parser,
                        generic vs grounded drafts, company-fit checks, the timeline
  demos/factStore.ts    the shared bridge from a demo's facts to the retrieval engine
  demos/player.ts       the demo players' timeline: scenes, title cards, pacing
  demos/revenue/        /revenue-gtm-demo: seed data (data/), schemas, KB with PII scrubbing, traps,
                        the reconciled book, offline compiler, skills, checks, surfaces, roles, metrics,
                        the player timeline (script.ts)
  services.ts           what the API routes call (tested directly against Postgres)
content/
  domains/<industry>/   domain_pack.yaml, model.yaml (starting context database), rules.yaml (traps),
                        docs/ (8 documents + metrics YAML), sources/ (browsable files per system)
  domains/lending|sales/questions.yaml   46 and 40 questions with gold SQL
  eval/questions.yaml   Ridgeline's 56 questions with gold SQL (Postgres)
  procurement/acme-foods/   the procurement demo's 11 synthetic documents (Markdown and CSV)
tests/                  vitest (tests/revenue/ for the revenue demo)      e2e/  playwright
```

## Planted traps

Every trap is described in its industry's `rules.yaml`, with the document that explains it and a detection query.
The Step 5 messiness checks find them without reading that file.

**Ridgeline Energy**

1. Rig R-07's March daily reports are duplicated.
2. R-03 and R-11 report depth in metres.
3. A NULL `events.responsible_party` means "under review".
4. The latest sensor reading is the highest `(snap_ts, snap_key)`, even if NULL.
5. `Eagle North` was renamed `EN-Block` on 2024-07-01.
6. `jobs.cost_usd` includes mobilisation for Apex Drilling and Kestrel Wireline only.
7. `wells.status = 'Drilling'` is stale with no report in 60+ days.
8. The report day runs 06:00–06:00.

**NorthStar Lending**

1. Broker applications from March 2024 were loaded twice (count distinct borrower + application date).
2. Branches B-07 and B-08 record `loan_amount` in thousands.
3. A NULL `investor` means the loan is held in portfolio.
4. Every rate-lock change is a new row; only the highest `lock_seq` is current, though older rows can still say `Locked`.
5. `Conventional 30` was renamed `Conventional 30 Fixed` on 2024-05-01.
6. For Atlas Capital and Pinecrest Funding, `gain_on_sale_usd` already includes the fee income.
7. `In Process` with no milestone for 45+ days is not active pipeline.
8. Milestone timestamps are UTC; the business day is Eastern (UTC−5).

**Keyline Identity**

1. EMEA deals created in February 2024 were imported twice.
2. APAC reps SR-129 to SR-132 have `amount_usd` in thousands.
3. A NULL `source` means attribution is under review (Unattributed), not Sales.
4. Every quote change is a new row; only the highest `quote_version` is current.
5. The `SMB` segment was renamed `SMB Velocity` on 2024-05-01.
6. The Strategic team's `amount_usd` already includes services.
7. Open deals with no stage change for 90+ days are not real pipeline.
8. Quarters are fiscal: the fiscal year starts 1 February, so Q2 is May–July.

## Inspiration

The three domains are inspired by use cases WisdomAI describes publicly: drilling operations (the energy /
ConocoPhillips case study), mortgage lender analytics (Blend) and B2B sales pipeline (Descope). All company
names, people, data and documents here are invented.
