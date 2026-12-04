/**
 * GET /api/auth/session — who is the bearer of this token?
 *
 * The admin calls this on load so a page refresh doesn't ask the editor to type
 * their password again while the token is still valid.
 */

import type { Env } from '../../_shared/json';
import { currentUser, json, preflight } from '../../_shared/json';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ user: null }, 401);

  // Confirm the account still exists and hasn't been deactivated since sign-in.
  const row = await env.DB.prepare(
    `SELECT email, display_name, role, active FROM users WHERE email = ? LIMIT 1`,
  )
    .bind(session.email)
    .first<{ email: string; display_name: string; role: typeof session.role; active: number }>();

  if (!row || !row.active) return json({ user: null }, 401);

  return json({
    user: { email: row.email, name: row.display_name, role: row.role },
  });
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();