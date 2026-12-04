-- G.O.A.L. editorial database — migration 006: the Astro post date and status
--
-- Zotero holds one date per record — when it entered the Zotero library. That is
-- not the same as when it is *posted* here: the same record can be posted now,
-- backdated into an earlier month, or held in an archive.
--
--   post_date  when it is posted. Defaults to the record's Zotero date.
--   status     archive  — lives in the archive only
--              main     — a regular post
--              featured — a home-page carousel row
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/006-post-dates.sql

CREATE TABLE IF NOT EXISTS post_dates (
  zotero_key  TEXT    PRIMARY KEY,
  post_date   TEXT,                              -- YYYY-MM[-DD]; NULL means use Zotero's
  status      TEXT    NOT NULL DEFAULT 'archive', -- archive|main|featured
  slot        TEXT,                              -- which carousel, when status = featured
  note        TEXT,
  updated_by  TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
