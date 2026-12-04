/**
 * Record the keys already present in the Vectorize index into D1.
 *
 * There are two writers to the semantic index: `seed-vectorize.mjs` (a manual
 * or CI run) and the nightly `goal-vector-sync` Worker. Both need to know what
 * is already there. The Worker asks D1, because probing Vectorize costs 125
 * getByIds calls at 20 ids each and does not finish inside one invocation.
 *
 * Run this once after seeding the index out-of-band, so the Worker's first
 * night does not re-embed work that has already been done:
 *
 *   node scripts/backfill-vector-state.mjs
 *
 * Safe to re-run: it is an idempotent upsert.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX_NAME = 'goal-semantic';
const MODEL = '@cf/baai/bge-small-en-v1.5';

function credentials() {
  const candidates = [
    process.env.CLOUDFLARE_API_TOKEN,
    (() => {
      try {
        return /cfat_[A-Za-z0-9]+/.exec(readFileSync(path.resolve(ROOT, '../../Cloudflare.env'), 'utf8'))?.[0];
      } catch {
        return undefined;
      }
    })(),
  ];
  const token = candidates.find(Boolean);

  let account = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!account) {
    try {
      account = /accounts\/([0-9a-f]+)/.exec(readFileSync(path.resolve(ROOT, '../../Cloudflare.env'), 'utf8'))?.[1];
    } catch {
      /* missing */
    }
  }

  let databaseId = process.env.GOAL_D1_DATABASE_ID;
  if (!databaseId) {
    databaseId = /database_id\s*=\s*"([^"]+)"/.exec(readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8'))?.[1];
  }

  if (!token || !account || !databaseId) {
    console.error('Missing Cloudflare API token, account id, or D1 database id.');
    process.exit(1);
  }
  return { token, account, databaseId };
}

async function d1Query({ token, account, databaseId }, sql, params) {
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

async function main() {
  const creds = credentials();
  const docs = JSON.parse(readFileSync(path.join(ROOT, 'public', 'data', 'search-index.json'), 'utf8')).docs || [];
  console.log(`Recording ${docs.length} key(s) as indexed in D1…`);

  // SQLite caps bound variables at 999; D1 rejects well below that in practice,
  // so keep each statement small. 30 rows × 3 columns.
  const CHUNK = 30;
  let written = 0;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const batch = docs.slice(i, i + CHUNK);
    const placeholders = batch.map(() => '(?, ?, ?)').join(', ');
    const params = batch.flatMap((d) => [d.i, INDEX_NAME, MODEL]);
    await d1Query(
      creds,
      `INSERT INTO vector_items (zotero_key, index_name, model) VALUES ${placeholders}
       ON CONFLICT(zotero_key) DO UPDATE SET indexed_at = datetime('now')`,
      params,
    );
    written += batch.length;
    process.stdout.write(`  ${written}/${docs.length}\r`);
  }

  const rows = await d1Query(creds, `SELECT COUNT(*) AS n FROM vector_items WHERE index_name = ?`, [INDEX_NAME]);
  console.log(`\nvector_items now holds ${rows[0]?.n ?? 0} row(s) for ${INDEX_NAME}.`);
}

main().catch((err) => {
  console.error(`Backfill failed: ${err.message}`);
  process.exit(1);
});