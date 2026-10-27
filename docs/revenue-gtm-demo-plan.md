# /revenue-gtm-demo: plan

A public page that shows the context layer working for a sales and revenue team. The seller is
Keyline Identity, the fictional company already used for the B2B sales industry. The assistant
is called the **Revenue Context Assistant**. Everything runs in the browser from typed seed data,
with no API key and no network calls. The as-of date is Wednesday 24 September 2025, the week of
the Q3 forecast call.

## What I read first

- `/procurement-demo`: `app/procurement-demo/page.tsx`, `components/procurement/*`,
  `lib/procurement/*` (facts with source spans, retrieval, drafts, rule-based fit checks),
  `tests/procurement.test.ts` and its browser test in `e2e/app.spec.ts`.
- The engine: `lib/engine/retrieve.ts` (spreading retrieval and token counts), `embed.ts`,
  `types.ts`, `compile.ts` (the offline compiler: rules apply only when known, otherwise it
  falls back and records the assumption, or abstains), `ready.ts`.
- Keyline Identity: `lib/domains/sales/*`, `content/domains/sales/*` and its 8 traps in
  `rules.yaml` (duplicates, amounts in thousands, NULL source, quote versions, renamed segment,
  bundled services, stale pipeline, fiscal quarters).
- Shared services: `lib/privacy/scrub.ts` (PII scrubber), `lib/ai/claude.ts` (Claude SDK,
  zod outputs, metering), `lib/usage` (per-person spend limits), `lib/stepWhy.ts` and
  `components/StepWhy.tsx` ("Why this step?" popups), `middleware.ts` (public routes).

## Reuse (not forked)

| What | Where | How the revenue demo uses it |
|---|---|---|
| Retrieval engine | `lib/engine/retrieve.ts`, `embed.ts` | Every source passage becomes a fragment. Questions light up passages; token counts (sent vs everything) come from the same call. |
| Fact store adapter | `lib/procurement/kb.ts` (generic part moved to `lib/demos/factStore.ts`) | One adapter turns passages into engine fragments and links, for both demos. |
| Offline compiler idea and `Abstain` | `lib/engine/compile.ts` | Rules apply only when approved; otherwise the answer falls back to what CRM fields alone say, or abstains with the reason. |
| PII scrubber | `lib/privacy/scrub.ts` | Runs on every email, transcript and Slack message before anything else reads it. The badge shows the count. |
| Claude path | `lib/ai/claude.ts`, `lib/usage` | Optional "Live AI" toggle (only when a key exists): same output structure, metered, spend limits apply. |
| "Why this step?" | `components/StepWhy.tsx`, `lib/stepWhy.ts` | Same popup per step, plus a revenue example next to plain RAG. |
| Look and feel | `lib/theme.ts`, `components/ui.tsx`, tailwind tokens | Same palette, cards and focus styles. |

## Add

- `app/revenue-gtm-demo/page.tsx`, and `app/api/revenue-demo/live/route.ts` (Live AI, optional).
- `lib/demos/revenue/data/*.ts`: one typed file per source (11 sources), `types.ts`, `schema.ts` (zod).
- `lib/demos/revenue/`: `traps.ts` (10 detectors), `glossary.ts`, `rules.ts`, `kb.ts`,
  `questions.ts` (5 personas x 4 questions, plus 4 "I don't know" cases), `offlineCompiler.ts`,
  `skills.ts` (4 skills, generic and grounded), `checks.ts` (10 checks), `surfaces.ts`,
  `snapshot.ts` (what changed since last week), `metrics.ts`, `roles.ts`.
- `components/revenue-demo/`: `PersonaPicker`, `SideBySide`, `ScoreCard`,
  `SurfacePreview`, `SnapshotDiff`, `MetricsPanel`, `AbstainCard`, plus the page shell.
- Tests: `tests/revenue/*.test.ts` (vitest picks up `tests/**/*.test.ts`) and
  `e2e/revenue-gtm-demo.spec.ts` (Playwright's test folder is `e2e/`).
- Played like `/procurement-demo`: the player shell moved to `components/demo-player/` (timing in
  `lib/demos/player.ts`) and both demos use it; the revenue timeline is `lib/demos/revenue/script.ts`
  and its screens are `components/revenue-demo/`: `ModelScreen`, `SourcesScreen`, `ExtractScreen`
  and `HealthScreen` (Steps 2 to 5, laid out like the app's own pages for those steps), `Screens.tsx`
  (Steps 1, 7 and 8), `Workbench.tsx` (Step 6) and `AppParts.tsx` (what they share).
- Also added while building: `answer.ts` (the shared answer shape), `book.ts` (the reconciled book),
  `learning.ts` (hint to rule), `steps.ts` (what each step shows: the six areas and model review,
  systems, the ten extraction KPIs and graph explorer, trap clusters and readiness) and the Live AI route.
- Small edits: `middleware.ts` (public route), links from the home page and `/demo`,
  an optional `example` prop on the "Why this step?" dialog.

## How answers work

1. Seed data is checked against zod schemas, text sources are scrubbed, and every record becomes
   a passage with a source id, a quote and a date.
2. Trap detectors are plain functions over the data. Each returns evidence passages.
3. The offline compiler answers each question twice. Generic uses CRM fields only. Grounded uses
   everything: glossary, approved rules, trap findings and cross-source checks. Every grounded
   line cites passages; where sources run out it abstains and names the owner.
4. `checks.ts` scores both outputs with the same 10 checks. Scores are computed from claims and
   citations, never typed in.
5. Accuracy is measured over the 24-question set with expected outcomes, in three stages:
   CRM fields only, full context, and after the learned rule.
