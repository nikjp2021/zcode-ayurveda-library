-- G.O.A.L. editorial database — migration 007: stack status history
--
-- A status check is worthless as a point in time: the question that matters is
-- "is this better or worse than last night", so every run is recorded and the
-- admin can compare a snapshot against the one before it.
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/007-status-checks.sql

CREATE TABLE IF NOT EXISTS status_checks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  run_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  -- JSON: { check_name: { ok, value, detail } } — one row per run, so a trend is
  -- one query and the shape can grow without a migration.
  results      TEXT    NOT NULL,
  ok_count     INTEGER NOT NULL DEFAULT 0,
  fail_count   INTEGER NOT NULL DEFAULT 0,
  duration_ms  INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_status_checks_run_at ON status_checks(run_at DESC);
