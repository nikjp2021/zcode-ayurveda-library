-- G.O.A.L. editorial database schema (Cloudflare D1)
--
-- Applied with:  npx wrangler d1 execute goal-editorial --file=schema.sql --remote
--
-- Design notes:
--   * Users carry a role. Capabilities are checked per endpoint, not per page.
--   * Every pin records who added it, so "Curated by" attribution is a property
--     of the data rather than something the UI has to remember to add.
--   * The audit log makes every editorial action traceable, which is what the
--     Editorial Governance document requires of the workflow.

-- ── Users ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT    NOT NULL UNIQUE,      -- identity from Cloudflare Access
  display_name  TEXT    NOT NULL,
  -- admin    : manage users, collections, and all curation
  -- curator  : pin, edit records, write impact statements
  -- viewer   : read only (auditors, board members, reviewers)
  role          TEXT    NOT NULL DEFAULT 'viewer'
                        CHECK (role IN ('admin', 'curator', 'viewer')),
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  created_by    TEXT                            -- email of the admin who added them
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ── Pins (curated selections) ─────────────────────────────────────
-- A pin references a Zotero item by key. The citation, abstract and DOI always
-- come from the synced Zotero data; pins only carry the editorial layer.
CREATE TABLE IF NOT EXISTS pins (
  zotero_key    TEXT    PRIMARY KEY,
  headline      TEXT,                           -- curator-written card headline
  impact        TEXT,                           -- curator-written impact statement
  pillar        TEXT,                           -- explore|evidence|innovation|integration
  note          TEXT,                           -- internal curator note
  source_category TEXT,                         -- classical|clinical|research|media
  added_by      TEXT    NOT NULL,               -- user email — attribution
  added_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_pins_pillar ON pins(pillar);
CREATE INDEX IF NOT EXISTS idx_pins_added_by ON pins(added_by);

-- ── Collections ("packages" of curated items) ────────────────────
CREATE TABLE IF NOT EXISTS collections (
  id            TEXT    PRIMARY KEY,           -- slug, e.g. "monthly-highlights-2026-12"
  title         TEXT    NOT NULL,
  description   TEXT,
  -- Who may see it: public collections appear on the site.
  visibility    TEXT    NOT NULL DEFAULT 'public'
                        CHECK (visibility IN ('public', 'internal')),
  created_by    TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Membership is ordered so a collection has a definite display order.
CREATE TABLE IF NOT EXISTS collection_items (
  collection_id TEXT    NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  zotero_key    TEXT    NOT NULL,
  position      INTEGER NOT NULL DEFAULT 0,
  added_by      TEXT    NOT NULL,
  added_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (collection_id, zotero_key)
);

CREATE INDEX IF NOT EXISTS idx_col_items_order ON collection_items(collection_id, position);

-- ── Audit log ─────────────────────────────────────────────────────
-- Append-only record of editorial action, for the transparency the governance
-- document requires. Never updated or deleted in normal operation.
CREATE TABLE IF NOT EXISTS audit_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  actor         TEXT    NOT NULL,              -- user email
  action        TEXT    NOT NULL,              -- pin.create, pin.update, user.role, …
  target        TEXT,                          -- zotero key, collection id, user email
  detail        TEXT,                          -- JSON of what changed
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log(target);
-- ── Vector index state ───────────────────────────────────────────
-- Which Zotero keys the semantic index holds. Asking Vectorize which of 2,489
-- keys exist means 125 getByIds calls per run (the binding caps at 20 ids each),
-- which does not fit a nightly Worker invocation. D1 answers the same question
-- in one query. The nightly worker and the seed script both write here.
CREATE TABLE IF NOT EXISTS vector_items (
  zotero_key  TEXT PRIMARY KEY,
  indexed_at  TEXT NOT NULL DEFAULT (datetime('now')),
  index_name  TEXT NOT NULL DEFAULT 'goal-semantic',
  model       TEXT
);

CREATE INDEX IF NOT EXISTS idx_vector_items_index ON vector_items(index_name);

-- ── Zotero mirror (the naive sync, now scheduled) ───────────────
-- The library's own copy of the Zotero records. The nightly worker pulls the
-- delta into here, so the search index and the vector index can both be rebuilt
-- from it without re-fetching the whole library.
CREATE TABLE IF NOT EXISTS zotero_items (
  zotero_key   TEXT PRIMARY KEY,
  title        TEXT,
  authors      TEXT,        -- comma-joined
  year         INTEGER,
  publication  TEXT,
  tags         TEXT,        -- comma-joined
  pillar       TEXT,
  doi          TEXT,
  url          TEXT,
  abstract     TEXT,
  -- Zotero's per-item version counter; a change bumps it, which is how the
  -- nightly job decides what to re-fetch.
  version      INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_zotero_items_pillar ON zotero_items(pillar);

-- Where the nightly run got to, so each run only pulls what changed since.
CREATE TABLE IF NOT EXISTS sync_cursor (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  last_library_version INTEGER NOT NULL DEFAULT 0,
  last_run_at    TEXT,
  last_status    TEXT
);

-- ── Migration 003: AI-drafted findings on pins ─────────────────────
-- A pin can carry a generated "what this record actually found" block, written
-- by the same retrieval path GOAL-Chat uses. An editor reviews it — either by
-- editing the text, or by ticking the box — and only then does the
-- "Editor reviewed" tag appear on the card.
--
-- Applied with: npx wrangler d1 execute goal-editorial --remote \
--                 --file=migrations/003-pin-findings.sql
