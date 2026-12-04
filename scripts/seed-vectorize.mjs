/**
 * Seed the Cloudflare Vectorize index `goal-semantic` from the synced Zotero data.
 *
 *   node scripts/seed-vectorize.mjs                 # incremental — only new items
 *   node scripts/seed-vectorize.mjs --full          # re-embed everything
 *   node scripts/seed-vectorize.mjs --limit 200     # cap the items processed
 *
 * Embeddings come from Cloudflare Workers AI (bge-small-en-v1.5, 384 dimensions),
 * which is the same dimensionality as the Vectorize index — so a query embedded
 * by `/api/semantic` is directly comparable to what is stored here.
 *
 * IMPORTANT: this index must NOT be seeded with the MiniLM vectors in
 * public/data/embeddings.json. MiniLM and bge produce different vector spaces, and
 * vectors from the two models are not comparable. Anything client-side MiniLM
 * builds is for the local, offline fallback only.
 *
 * Runs entirely from the Cloudflare REST API, so it works from any machine with
 * the account token and needs no wrangler daemon.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || /accounts\/([0-9a-f]+)/.exec(cloudflareEnvText())?.[1];
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || /cfat_[A-Za-z0-9]+/.exec(cloudflareEnvText())?.[0];
const INDEX = 'goal-semantic';
const MODEL = '@cf/baai/bge-small-en-v1.5';
const EMBED_BATCH = 100; // Workers AI accepts a batch of texts in one call
const UPSERT_BATCH = 500; // Vectorize upsert limit per request
const DEFAULT_LIMIT = 20000;

function cloudflareEnvText() {
  for (const file of [path.resolve(ROOT, '../../Cloudflare.env'), path.resolve(ROOT, '../Cloudflare.env')]) {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      /* try the next */
    }
  }
  return '';
}

const argv = process.argv.slice(2);
const FULL = argv.includes('--full');
const limitArgIndex = argv.indexOf('--limit');
const LIMIT = limitArgIndex >= 0 ? Number(argv[limitArgIndex + 1]) || DEFAULT_LIMIT : DEFAULT_LIMIT;

if (!TOKEN || !ACCOUNT) {
  console.error('Cloudflare credentials not found (Cloudflare.env or CLOUDFLARE_API_TOKEN/ACCOUNT_ID).');
  process.exit(1);
}

const BASE = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;
const AUTH = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

async function cf(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { ...AUTH, ...(init.headers || {}) } });
  const payload = await res.json();
  if (!payload.success) {
    throw new Error(`${path} → ${JSON.stringify(payload.errors)}`);
  }
  return payload.result;
}

/** Embed a batch of texts. Returns arrays of 384 floats. */
async function embed(texts) {
  const result = await cf(`/ai/run/${MODEL}`, {
    method: 'POST',
    body: JSON.stringify({ text: texts }),
  });
  const data = result?.data || [];
  if (data.length !== texts.length) {
    throw new Error(`Workers AI returned ${data.length} embeddings for ${texts.length} texts`);
  }
  return data;
}

/** Ask Vectorize which of these keys it already holds. */
async function existingKeys(keys) {
  const have = new Set();
  for (let i = 0; i < keys.length; i += 1000) {
    const chunk = keys.slice(i, i + 1000);
    // The REST path uses hyphens, not underscores (get_by_ids is a 404).
    const res = await cf(`/vectorize/indexes/${INDEX}/get-by-ids`, {
      method: 'POST',
      body: JSON.stringify({ ids: chunk }),
    });
    for (const match of res || []) have.add(match.id);
  }
  return have;
}

/** Build the text an item is embedded on: title + authors + journal + abstract. */
function documentText(doc) {
  return [doc.t, (doc.a || []).join(', '), doc.j, (doc.b || '').slice(0, 1200)]
    .filter(Boolean)
    .join('\n');
}

function metadataFor(doc) {
  // Metadata is searchable and returnable, but Vectorize caps indexed-metadata
  // bytes per vector — keep it to the fields the UI displays and filters on.
  return {
    k: doc.i,
    t: doc.t,
    a: (doc.a || []).slice(0, 4).join(', '),
    y: doc.y || null,
    j: doc.j || null,
    p: doc.p || null,
    g: (doc.g || []).slice(0, 8),
  };
}

async function main() {
  const indexFile = path.join(ROOT, 'public', 'data', 'search-docs.json');
  let docs;
  try {
    docs = JSON.parse(readFileSync(indexFile, 'utf8')).docs || [];
  } catch {
    console.error(`Could not read ${indexFile} — run \`npm run build:search\` first.`);
    process.exit(1);
  }

  const all = docs.slice(0, LIMIT);
  console.log(`Loaded ${all.length} searchable item(s) from search-docs.json`);

  const have = FULL ? new Set() : await existingKeys(all.map((d) => d.i));
  console.log(`${have.size} already indexed; ${all.length - have.size} to embed${FULL ? ' (full re-index)' : ''}`);

  const todo = all.filter((d) => !have.has(d.i));
  if (!todo.length) {
    console.log('Vector index is already up to date.');
    return;
  }

  let embedded = 0;
  for (let i = 0; i < todo.length; i += EMBED_BATCH) {
    const batch = todo.slice(i, i + EMBED_BATCH);
    const vectors = await embed(batch.map(documentText));

    for (let j = 0; j < vectors.length; j += UPSERT_BATCH) {
      const slice = batch.slice(j, j + UPSERT_BATCH);
      const body = slice
        .map((doc, k) =>
          JSON.stringify({
            id: doc.i,
            values: vectors[j + k],
            metadata: metadataFor(doc),
          }),
        )
        .join('\n');

      await cf(`/vectorize/indexes/${INDEX}/upsert`, {
        method: 'POST',
        // Vectorize's upsert endpoint reads newline-delimited JSON.
        headers: { 'Content-Type': 'application/x-ndjson' },
        body,
      });
    }

    embedded += batch.length;
    process.stdout.write(`  embedded ${embedded}/${todo.length}\r`);
  }

  console.log(`\nSeeded ${embedded} vector(s) into ${INDEX} using ${MODEL}.`);
}

main().catch((err) => {
  console.error(`\nSeeding failed: ${err.message}`);
  process.exit(1);
});