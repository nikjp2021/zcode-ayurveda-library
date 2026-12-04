/**
 * Seed the D1 zotero_items mirror from the locally synced Zotero data.
 *
 *   node scripts/backfill-zotero-mirror.mjs
 *
 * The nightly Worker pulls Zotero *deltas* into this table. Seeding it once
 * locally means the Worker's first run is a no-op instead of re-fetching 12,505
 * records inside one cron invocation, which would not fit a Worker's limits.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const text = readFileSync(path.resolve(ROOT, '../../Cloudflare.env'), 'utf8');
const token = /cfat_[A-Za-z0-9]+/.exec(text)?.[0];
const account = /accounts\/([0-9a-f]+)/.exec(text)?.[1];
const databaseId = /database_id\s*=\s*"([^"]+)"/.exec(
  readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8'),
)?.[1];

if (!token || !account || !databaseId) {
  console.error('Cloudflare credentials or D1 database id not found.');
  process.exit(1);
}

async function d1(sql, params) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${databaseId}/query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql, params }),
    },
  );
  const payload = await res.json();
  if (!payload.success) throw new Error(JSON.stringify(payload.errors));
  return payload.result?.[0]?.results || [];
}

const PILLAR_BY_COLLECTION = {
  PPPYGQCH: 'explore',
  '4KWSNPIW': 'evidence',
  D5G69V4B: 'innovation',
  '7C4IELLF': 'integration',
};

async function main() {
  const items = JSON.parse(readFileSync(path.join(ROOT, 'src', 'content', 'items', 'all-items.json'), 'utf8'));
  console.log(`backfilling ${items.length} record(s) into D1 zotero_items`);

  let written = 0;
  const CHUNK = 9; // D1 rejects >100 bound variables per request; 9 rows x 10 cols = 90

  for (let i = 0; i < items.length; i += CHUNK) {
    const batch = items.slice(i, i + CHUNK);
    const placeholders = batch.map(() => '(?,?,?,?,?,?,?,?,?,?)').join(', ');
    const params = batch.flatMap((it) => {
      const m = it.metadata || {};
      return [
        it.zoteroKey || it.id,
        it.title || '',
        (m.authors || []).join(', '),
        m.year || null,
        m.publication || '',
        (m.tags || []).join(', '),
        it.pillar || null,
        m.doi || '',
        m.url || '',
        it.abstract || it.content || '',
      ];
    });
    await d1(
      `INSERT INTO zotero_items (zotero_key, title, authors, year, publication, tags, pillar, doi, url, abstract)
       VALUES ${placeholders}
       ON CONFLICT(zotero_key) DO UPDATE SET
         title=excluded.title, authors=excluded.authors, year=excluded.year,
         publication=excluded.publication, tags=excluded.tags, pillar=excluded.pillar,
         doi=excluded.doi, url=excluded.url, abstract=excluded.abstract,
         updated_at=datetime('now')`,
      params,
    );
    written += batch.length;
    process.stdout.write(`  ${written}/${items.length}\r`);
  }

  // Seed the cursor to the library's CURRENT version, not to 1. `since=1` means
  // "everything", which makes the first nightly run re-fetch all 12,505 records —
  // that does not fit one Worker invocation and it is not what a delta is for.
  const cursorHeader = await fetch('https://api.zotero.org/groups/4545912/collections?limit=1', {
    headers: { 'Zotero-API-Version': '3', 'Zotero-API-Key': process.env.ZOTERO_API_KEY },
  });
  const libraryVersion = Number(cursorHeader.headers.get('Last-Modified-Version') || 0);

  await d1(
    `INSERT INTO sync_cursor (id, last_library_version, last_run_at, last_status)
     VALUES (1, ?, datetime('now'), 'backfilled')
     ON CONFLICT(id) DO UPDATE SET last_library_version=excluded.last_library_version,
       last_run_at=datetime('now'), last_status=excluded.last_status`,
    [libraryVersion],
  );
  console.log(`sync cursor set to library version ${libraryVersion}`);

  const rows = await d1('SELECT COUNT(*) AS n FROM zotero_items', []);
  console.log(`\nzotero_items now holds ${rows[0].n} record(s).`);
}

main().catch((err) => {
  console.error(`Backfill failed: ${err.message}`);
  process.exit(1);
});