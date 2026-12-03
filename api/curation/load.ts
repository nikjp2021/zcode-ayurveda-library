/**
 * Serverless function: read the curation pin set from Postgres.
 * Used by the admin UI so it always loads the live database state rather than
 * a snapshot baked into the site.
 */

import { neon } from '@neondatabase/serverless';

interface PinRow {
  zotero_key: string;
  headline: string | null;
  impact: string | null;
  pillar: string | null;
  note: string | null;
  added_by: string | null;
  added_at: string | null;
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);

  const sql = process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null;
  if (!sql) return json({ pins: [], configured: false }, 200);

  try {
    await sql.query(`CREATE TABLE IF NOT EXISTS curation_pins (
      zotero_key TEXT PRIMARY KEY,
      headline   TEXT,
      impact     TEXT,
      pillar     TEXT,
      note       TEXT,
      added_by   TEXT,
      added_at   TIMESTAMPTZ DEFAULT now()
    );`);

    const rows = (await sql.query('SELECT * FROM curation_pins ORDER BY added_at DESC')) as PinRow[];

    const pins = (rows || []).map((r) => ({
      key: r.zotero_key,
      headline: r.headline || undefined,
      impact: r.impact || undefined,
      pillar: r.pillar || undefined,
      note: r.note || undefined,
      addedBy: r.added_by || undefined,
      addedAt: r.added_at || undefined,
    }));

    return json({ pins, configured: true, count: pins.length }, 200);
  } catch (err) {
    return json({ pins: [], configured: false, error: (err as Error).message }, 200);
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}