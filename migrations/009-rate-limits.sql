-- G.O.A.L. editorial database — migration 009: rate limiting
--
-- The AI routes call a language model on a free tier shared by the whole site.
-- Before this, a single caller in a loop could drain that quota and the failure
-- would present as "Ask AI is down" to everyone else. One row per call, swept by
-- the reader, so no scheduled job is needed and the table stays small.
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/009-rate-limits.sql

CREATE TABLE IF NOT EXISTS rate_limits (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  route      TEXT    NOT NULL,               -- ask | draft | zoteroSearch
  identity   TEXT    NOT NULL,               -- user:<email> or ip:<address>
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_lookup ON rate_limits(route, identity, created_at DESC);