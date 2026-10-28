-- Pin the search path so unqualified names always mean public (a role named like a schema would shadow it).
SET search_path = public;
-- Application tables (accounts, usage, feedback, synced state) and the context database (schema ctx).
-- Idempotent: safe to run on every deploy.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  name text NOT NULL,
  password_hash text,
  role text NOT NULL CHECK (role IN ('admin', 'member', 'guest')),
  limit_usd numeric,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);

-- Who visited the site: one row per page view (IP and rough location from the host's headers).
-- Kept 90 days; shown on /admin/visitors behind VISITS_KEY.
CREATE TABLE IF NOT EXISTS site_visits (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  ip text NOT NULL,
  country text,
  city text,
  path text NOT NULL,
  referrer text,
  user_agent text,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS site_visits_at ON site_visits (at);
CREATE INDEX IF NOT EXISTS site_visits_ip ON site_visits (ip, at);
-- How long each page view was looked at (lib/visitTrack.ts), with no login: a random id per page
-- view and per browser tab, "still here" signals while it stays open, and how it ended. Visits
-- from before this was added have no view_id, and show as "not available".
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS view_id uuid;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS session_id text;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS active_ms integer;      -- time the page was in view
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS last_ping_at timestamptz;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS ping_seq integer;       -- keeps the newest signal when they arrive out of order
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS hidden boolean;         -- in a background tab at the last signal
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS ended_at timestamptz;
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS end_reason text;        -- moved (to another page) or closed
ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS demo jsonb;             -- a demo page: the steps watched and for how long
CREATE UNIQUE INDEX IF NOT EXISTS site_visits_view ON site_visits (view_id);
CREATE INDEX IF NOT EXISTS site_visits_session ON site_visits (session_id, at);

CREATE TABLE IF NOT EXISTS invites (
  code text PRIMARY KEY,
  email text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  used_by uuid REFERENCES users(id) ON DELETE SET NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usage_events (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  model text NOT NULL,
  purpose text NOT NULL,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  cache_read_tokens integer NOT NULL DEFAULT 0,
  cache_write_tokens integer NOT NULL DEFAULT 0,
  audio_seconds real NOT NULL DEFAULT 0,
  cost_usd numeric(12, 6) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS usage_events_user ON usage_events (user_id, created_at);

CREATE TABLE IF NOT EXISTS feedback (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  question text,
  sql text,
  rating integer,
  hint text,
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_state (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS intent_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  profile jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- context database
CREATE SCHEMA IF NOT EXISTS ctx;

-- Structured store: one row per fragment.
CREATE TABLE IF NOT EXISTS ctx.fragments (
  id text PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  section text NOT NULL,
  subject text NOT NULL,
  key text,
  title text NOT NULL,
  original_text text NOT NULL,
  lean_text text NOT NULL,
  use_lean boolean NOT NULL DEFAULT true,
  payload jsonb NOT NULL DEFAULT '{}',
  source_id text NOT NULL,
  source_span jsonb,
  owner text NOT NULL,
  trust_grade char(1) NOT NULL,
  confidence real NOT NULL,
  scope text,
  valid_from date,
  valid_to date,
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'active',
  established real NOT NULL DEFAULT 0.3,
  fresh real NOT NULL DEFAULT 0.5,
  tier text NOT NULL DEFAULT 'on_probation',
  use_count integer NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fragments_ws ON ctx.fragments (workspace_id, status);

-- Vector store: embedding of the lean text + metadata.
CREATE TABLE IF NOT EXISTS ctx.fragment_vectors (
  fragment_id text PRIMARY KEY REFERENCES ctx.fragments(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  embedding real[] NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}'
);

-- Text store: lean text + metadata + pointer to the original span, full-text indexed.
CREATE TABLE IF NOT EXISTS ctx.fragment_text (
  fragment_id text PRIMARY KEY REFERENCES ctx.fragments(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL,
  lean_text text NOT NULL,
  tsv tsvector NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}',
  original_pointer jsonb
);
CREATE INDEX IF NOT EXISTS fragment_text_tsv ON ctx.fragment_text USING gin (tsv);

CREATE TABLE IF NOT EXISTS ctx.links (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL,
  src text NOT NULL REFERENCES ctx.fragments(id) ON DELETE CASCADE,
  dst text NOT NULL REFERENCES ctx.fragments(id) ON DELETE CASCADE,
  kind text NOT NULL,
  strength real NOT NULL DEFAULT 0.5,
  UNIQUE (workspace_id, src, dst, kind)
);

CREATE TABLE IF NOT EXISTS ctx.fragment_versions (
  id bigserial PRIMARY KEY,
  fragment_id text NOT NULL REFERENCES ctx.fragments(id) ON DELETE CASCADE,
  version integer NOT NULL,
  lean_text text NOT NULL,
  payload jsonb NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ctx.query_log (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL,
  question text NOT NULL,
  route jsonb NOT NULL,
  lit jsonb NOT NULL,
  sql text,
  abstained boolean NOT NULL,
  verdict text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ctx.workspace_meta (
  workspace_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  loaded_docs text[] NOT NULL DEFAULT '{}',
  resolved_conflicts jsonb NOT NULL DEFAULT '[]',
  corrections integer NOT NULL DEFAULT 0,
  last_consolidated_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ctx.ladder_runs (
  id bigserial PRIMARY KEY,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ctx.query_log ADD COLUMN IF NOT EXISTS used text[] NOT NULL DEFAULT '{}';
ALTER TABLE ctx.query_log ADD COLUMN IF NOT EXISTS persona text;

-- Questions confirmed in Step 1 join the eval set as candidates (gold SQL still to be written).
CREATE TABLE IF NOT EXISTS eval_candidates (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  question text NOT NULL,
  source text NOT NULL,
  personas text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, question)
);

-- One ladder per domain.
ALTER TABLE ctx.ladder_runs ADD COLUMN IF NOT EXISTS domain text NOT NULL DEFAULT 'drilling';

-- Files people upload in Step 2 ("Files" source). Text is kept when the file is readable.
CREATE TABLE IF NOT EXISTS ctx.uploads (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  mime text NOT NULL DEFAULT 'application/octet-stream',
  size integer NOT NULL,
  content text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uploads_workspace ON ctx.uploads (workspace_id, created_at DESC);
ALTER TABLE ctx.uploads ADD COLUMN IF NOT EXISTS data bytea;

-- Step 2: the context model. Items are typed JSON records; links, an audit trail of every
-- change, a queue of proposed changes, and versions (draft checkpoints and approved snapshots).
CREATE TABLE IF NOT EXISTS ctx.model_meta (
  workspace_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  domain text NOT NULL,
  seeded_at timestamptz NOT NULL DEFAULT now(),
  launched_at timestamptz,
  launched_by text
);
CREATE TABLE IF NOT EXISTS ctx.model_items (
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id text NOT NULL,
  family text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text,
  PRIMARY KEY (workspace_id, id)
);
CREATE TABLE IF NOT EXISTS ctx.model_links (
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  src text NOT NULL,
  dst text NOT NULL,
  kind text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (workspace_id, src, dst, kind)
);
CREATE TABLE IF NOT EXISTS ctx.model_changes (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id text,
  source text NOT NULL,
  actor text,
  reason text,
  before jsonb,
  after jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS model_changes_item ON ctx.model_changes (workspace_id, item_id, at DESC);
CREATE TABLE IF NOT EXISTS ctx.model_proposals (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL,
  title text NOT NULL,
  rationale text,
  actions jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ctx.model_versions (
  id bigserial PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version integer NOT NULL,
  kind text NOT NULL,
  label text,
  snapshot jsonb NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}',
  actor text,
  at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, version)
);
