-- G.O.A.L. editorial database — migration 004: which row a pin lands in
--
-- A pin knew *what* it was and *which theme*, but never *which carousel row* it
-- appears in, so only Editorial Picks could be curated from /admin. Monthly
-- Highlights and the four theme rows were baked into src/data/articles.ts and
-- needed a rebuild to change.
--
-- Applied once against the live D1 database:
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/004-pin-slot.sql
--
-- Existing pins keep working: the home page treats a NULL slot as 'editorial',
-- which is where they already appear.

ALTER TABLE pins ADD COLUMN slot TEXT;

-- No index: the admin loads the whole pin set at once (it is a dozen rows, not
-- thousands), so filtering happens client-side rather than in SQL.