-- G.O.A.L. editorial database — migration 002: user credentials
--
-- schema.sql created the `users` table before login existed. This adds the
-- credential columns (applied once against the live D1 database):
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/002-user-credentials.sql

ALTER TABLE users ADD COLUMN password_hash TEXT;   -- hex PBKDF2-SHA256, 100k iterations
ALTER TABLE users ADD COLUMN password_salt TEXT;  -- per-user random salt, hex
ALTER TABLE users ADD COLUMN last_login_at  TEXT;

-- The founder is the first administrator. The password is set out-of-band with
-- `npm run goal:admin:reset`, never seeded into version control.

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);