/**
 * POST /api/auth/login — exchange an email + password for a session token.
 *
 * The admin UI keeps this token in localStorage and sends it as
 * `Authorization: Bearer <token>` on every write endpoint. Tokens are signed
 * with HMAC-SHA256 using AUTH_SECRET and expire after 12 hours.
 */

import type { Env, Session } from '../../_shared/json';
import { audit, json, preflight, signToken, verifyPassword } from '../../_shared/json';

interface LoginBody {
  email?: string;
  password?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as LoginBody | null;
  const email = (body?.email || '').trim().toLowerCase();
  const password = body?.password || '';

  if (!email || !password) {
    return json({ error: 'Email and password are required.' }, 400);
  }

  const row = await env.DB.prepare(
    `SELECT email, display_name, role, active, password_hash, password_salt
       FROM users WHERE email = ? LIMIT 1`,
  )
    .bind(email)
    .first<{
      email: string;
      display_name: string;
      role: Session['role'];
      active: number;
      password_hash: string | null;
      password_salt: string | null;
    }>();

  // Same message for "no such user" and "wrong password" — don't leak membership.
  const failure = { error: 'Those credentials are not recognised.' };

  if (!row || !row.active || !row.password_hash || !row.password_salt) {
    return json(failure, 401);
  }

  const ok = await verifyPassword(password, row.password_salt, row.password_hash);
  if (!ok) return json(failure, 401);

  const session: Session = {
    email: row.email,
    role: row.role,
    name: row.display_name,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  };

  await env.DB.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE email = ?`).bind(email).run();
  await audit(env, email, 'auth.login', null, { role: row.role });

  return json({
    token: await signToken(env, session),
    user: { email: session.email, name: session.name, role: session.role },
  });
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();