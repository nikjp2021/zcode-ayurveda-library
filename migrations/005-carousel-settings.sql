-- G.O.A.L. editorial database — migration 005: per-row item counts
--
-- Each carousel row shows a fixed number of items. Governance fixes Monthly
-- Highlights at eight (two per pillar), and that number is the *centre* rather
-- than a hard limit: an editor may flex it by ±20% — six to nine items — so the
-- row can be trimmed in a lean month or extended in a rich one without leaving
-- the governance band.
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/005-carousel-settings.sql

CREATE TABLE IF NOT EXISTS carousel_settings (
  slot       TEXT    PRIMARY KEY,
  per_year   INTEGER NOT NULL DEFAULT 12,
  updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO carousel_settings (slot, per_year) VALUES
  ('monthly', 8),
  ('editorial', 12),
  ('explore', 12),
  ('evidence', 12),
  ('innovation', 12),
  ('integration', 12);
