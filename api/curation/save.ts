/**
 * Serverless function: persist curation edits to Postgres.
 *
 * The admin's write path. Nothing is written back to the Git repository —
 * curation lives in the database, and publishing triggers a Vercel rebuild
 * via a deploy hook.
 *
 * Env:
 *   DATABASE_URL      — Postgres connection string (Vercel injects this when a
 *                       Postgres/Neon integration is added to the project)
 *   ADMIN_TOKEN       — shared passphrase the editor types to unlock the admin
 *   DEPLOY_HOOK_URL   — optional; a Vercel Deploy Hook URL that triggers a
 *                       rebuild so pins appear on the public site
 */

import { neon } from '@neondatabase/serverless';

interface Pin {
  key: string;
  headline?: string;
  impact?: string;
  pillar?: string;
  note?: string;
  addedBy?: string;
  addedAt?: string;
}

interface SaveBody {
  token?: string;
  pins?: Pin[];
  message?: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS curation_pins (
  zotero_key TEXT PRIMARY KEY,
  headline   TEXT,
  impact     TEXT,
  pillar     TEXT,
  note       TEXT,
  added_by   TEXT,
  added_at   TIMESTAMPTZ DEFAULT now()
);
`;

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const adminToken = process.env.ADMIN_TOKEN;
  if (!adminToken) {
    return json({ error: 'ADMIN_TOKEN is not configured on this project.' }, 500);
  }

  let body: SaveBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  if (!body.token || body.token !== adminToken) {
    return json({ error: 'Unauthorized — check the admin token.' }, 401);
  }

  const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
  if (!sql) {
    return json({ error: 'DATABASE_URL is not configured. Add a Postgres integration to this project.' }, 500);
  }

  const pins = body.pins;
  if (!Array.isArray(pins)) return json({ error: 'Invalid payload: pins must be an array.' }, 400);

  try {
    await sql.query(SCHEMA);

    // Replace the pin set: delete rows not present, upsert the rest.
    await sql.query('DELETE FROM curation_pins');
    for (const p of pins) {
      if (!p?.key) continue;
      await sql.query(
        `INSERT INTO curation_pins (zotero_key, headline, impact, pillar, note, added_by, added_at)
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, now()))
         ON CONFLICT (zotero_key) DO UPDATE SET
           headline = EXCLUDED.headline,
           impact   = EXCLUDED.impact,
           pillar   = EXCLUDED.pillar,
           note     = EXCLUDED.note,
           added_by = EXCLUDED.added_by`,
        [p.key, p.headline ?? null, p.impact ?? null, p.pillar ?? null, p.note ?? null, p.addedBy ?? null, p.addedAt ?? null]
      );
    }

    // Ask Vercel to rebuild so the pins reach the public site.
    let published = false;
    const hook = process.env.DEPLOY_HOOK_URL;
    if (hook) {
      try {
        const res = await fetch(hook, { method: 'POST' });
        published = res.ok;
      } catch {
        published = false;
      }
    }

    return json({
      ok: true,
      saved: pins.length,
      published,
      note: published
        ? 'Saved and rebuild triggered — changes appear in about a minute.'
        : 'Saved to the database, but no rebuild was triggered (DEPLOY_HOOK_URL not set).',
    });
  } catch (err) {
    return json({ error: `Database write failed: ${(err as Error).message}` }, 500);
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}