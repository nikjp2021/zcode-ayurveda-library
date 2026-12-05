/**
 * /api/users — role-based multi-user management (admins only).
 *
 *   GET    → the roster
 *   POST   → add a user { email, displayName, role, password }
 *   PATCH  → change a role, active flag, or password  { email, ... }
 *   DELETE → remove a user  ?email=...
 *
 * The last remaining admin can't be demoted or removed, or the library would
 * lock itself out of its own editorial tooling.
 */

import type { Env, Role } from '../../_shared/json';
import { audit, can, currentUser, hashPassword, json, preflight, randomSalt } from '../../_shared/json';

const ROLES: Role[] = ['admin', 'curator', 'viewer'];

function isEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

async function adminCount(env: Env): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1`,
  ).first<{ n: number }>();
  return row?.n ?? 0;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign in required.' }, 401);
  if (!can(session.role, 'admin')) return json({ error: 'Administrators only.' }, 403);

  const users = await env.DB.prepare(
    `SELECT email, display_name, role, active, created_at, created_by, last_login_at
       FROM users ORDER BY created_at ASC`,
  ).all();

  return json({ users: users.results || [] });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign in required.' }, 401);
  if (!can(session.role, 'admin')) return json({ error: 'Administrators only.' }, 403);

  const body = (await request.json().catch(() => null)) as {
    email?: string;
    displayName?: string;
    role?: Role;
    password?: string;
  } | null;

  const email = (body?.email || '').trim().toLowerCase();
  const displayName = (body?.displayName || '').trim() || email;
  const role = body?.role || 'curator';
  const password = body?.password || '';

  if (!isEmail(email)) return json({ error: 'A valid email address is required.' }, 400);
  if (!ROLES.includes(role)) return json({ error: 'Unknown role.' }, 400);
  if (password.length < 10) {
    return json({ error: 'Set a password of at least 10 characters.' }, 400);
  }

  const existing = await env.DB.prepare(`SELECT email FROM users WHERE email = ?`).bind(email).first();
  if (existing) return json({ error: 'That person already has an account.' }, 409);

  const salt = randomSalt();
  const hash = await hashPassword(password, salt);

  await env.DB.prepare(
    `INSERT INTO users (email, display_name, role, password_hash, password_salt, created_by)
          VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(email, displayName, role, hash, salt, session.email)
    .run();

  await audit(env, session.email, 'user.create', email, { role, by: session.name });
  return json({ ok: true, email, role });
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign in required.' }, 401);
  if (!can(session.role, 'admin')) return json({ error: 'Administrators only.' }, 403);

  const body = (await request.json().catch(() => null)) as {
    email?: string;
    role?: Role;
    active?: boolean;
    password?: string;
    displayName?: string;
  } | null;

  const email = (body?.email || '').trim().toLowerCase();
  if (!isEmail(email)) return json({ error: 'A valid email address is required.' }, 400);

  const target = await env.DB.prepare(`SELECT * FROM users WHERE email = ?`).bind(email).first<{
    email: string;
    role: Role;
    active: number;
  }>();
  if (!target) return json({ error: 'No such user.' }, 404);

  // Guard the last admin against demotion or deactivation.
  // Only a change that actually demotes or deactivates may be refused. A
  // password-only patch carries no role, so testing role !== 'admin' would
  // refuse every password reset for the last administrator — which is exactly
  // the account most likely to need one.
  const demotes = body?.role !== undefined && body.role !== target.role;
  const deactivates = body?.active === false;
  if (target.role === 'admin' && (demotes || deactivates)) {
    if ((await adminCount(env)) <= 1) {
      return json({ error: 'The last administrator cannot be demoted or deactivated.' }, 409);
    }
  }

  const changes: Record<string, unknown> = {};

  if (body?.role !== undefined && ROLES.includes(body.role) && body.role !== target.role) {
    changes.role = body.role;
  }
  if (body?.active !== undefined) changes.active = body.active ? 1 : 0;
  if (typeof body?.displayName === 'string' && body.displayName.trim()) {
    changes.display_name = body.displayName.trim();
  }

  if (changes.role || changes.active !== undefined || changes.display_name) {
    const sets: string[] = [];
    const values: unknown[] = [];
    if (changes.role) {
      sets.push('role = ?');
      values.push(changes.role);
    }
    if (changes.active !== undefined) {
      sets.push('active = ?');
      values.push(changes.active);
    }
    if (changes.display_name) {
      sets.push('display_name = ?');
      values.push(changes.display_name);
    }
    values.push(email);
    await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE email = ?`).bind(...values).run();
  }

  if (typeof body?.password === 'string' && body.password.length >= 10) {
    const salt = randomSalt();
    const hash = await hashPassword(body.password, salt);
    await env.DB.prepare(`UPDATE users SET password_hash = ?, password_salt = ? WHERE email = ?`)
      .bind(hash, salt, email)
      .run();
    changes.password = 'rotated';
  }

  await audit(env, session.email, 'user.update', email, { changes, by: session.name });
  return json({ ok: true, email });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign in required.' }, 401);
  if (!can(session.role, 'admin')) return json({ error: 'Administrators only.' }, 403);

  const email = (new URL(request.url).searchParams.get('email') || '').trim().toLowerCase();
  if (!isEmail(email)) return json({ error: 'An email address is required.' }, 400);

  if (email === session.email) {
    return json({ error: 'You cannot remove your own account.' }, 409);
  }

  const target = await env.DB.prepare(`SELECT role FROM users WHERE email = ?`).bind(email).first<{
    role: Role;
  }>();
  if (!target) return json({ error: 'No such user.' }, 404);

  if (target.role === 'admin' && (await adminCount(env)) <= 1) {
    return json({ error: 'The last administrator cannot be removed.' }, 409);
  }

  await env.DB.prepare(`DELETE FROM users WHERE email = ?`).bind(email).run();
  await audit(env, session.email, 'user.delete', email, { by: session.name });

  return json({ ok: true, email });
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();