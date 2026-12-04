/**
 * GET /api/assets/probe — confirm the R2 binding is live in the runtime.
 *
 * Writes a small object to BUCKET, reads it back, and deletes it. The deploy only
 * proves the bucket name exists; this proves the Worker can actually reach it.
 * Returns the round-trip result as JSON so the check is machine-readable.
 */

import type { Env } from '../../_shared/json';
import { currentUser, json, preflight } from '../../_shared/json';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign in required.' }, 401);

  if (!env.BUCKET) {
    return json({ ok: false, error: 'No BUCKET binding in this environment.' }, 500);
  }

  const key = `_probe/${session.email}-${Date.now()}.txt`;
  const body = `r2 binding probe by ${session.email} at ${new Date().toISOString()}`;

  try {
    await env.BUCKET.put(key, body, { httpMetadata: { contentType: 'text/plain' } });
    const round = await env.BUCKET.get(key);
    const text = round ? await round.text() : null;
    await env.BUCKET.delete(key);

    return json({
      ok: text === body,
      bucket: 'goal-assets',
      key,
      readBack: text,
      bytes: body.length,
    });
  } catch (err) {
    return json({ ok: false, error: (err as Error).message }, 500);
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();