-- G.O.A.L. editorial database — migration 008: failed-login throttle
--
-- The password itself was never the weak point: PBKDF2-SHA256 at 100k
-- iterations, a per-user salt, an HMAC token that expires in 12 hours, and an
-- audit row for every attempt. What was missing was a ceiling on how many
-- guesses a stranger may make. Five failures against one email locks that
-- address for fifteen minutes, which is blunt and effective: a real person who
-- forgot their password asks for a reset, and a script moves on.
--
-- Counted per email, not per IP, because a Worker sees Cloudflare's anycast
-- address rather than the client's, and because a lockout that keyed on the
-- wrong address would lock out everyone.
--
--   npx wrangler d1 execute goal-editorial --remote \
--     --file=migrations/008-login-throttle.sql

CREATE TABLE IF NOT EXISTS login_attempts (
  email        TEXT    NOT NULL,
  failed_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  -- The lockout expires on its own: 15 minutes after the fifth failure. rows
  -- older than a day are swept by the nightly worker, so the table is bounded.
  locked_until TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email, failed_at DESC);