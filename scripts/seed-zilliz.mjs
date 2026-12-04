/**
 * Seed the Zilliz Cloud collection from the synced Zotero data.
 *
 *   node scripts/seed-zilliz.mjs                # incremental — only new items
 *   node scripts/seed-zilliz.mjs --full         # re-embed everything
 *   node scripts/seed-zilliz.mjs --limit 200    # cap the run
 *
 * Embeddings come from Cloudflare Workers AI (bge-small-en-v1.5, 384 dims),
 * the same model the site queries with, so scores are directly comparable.
 *
 * Run this after `npm run build:search`, which produces public/data/search-docs.json.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const ACCOUNT = /accounts\/([0-9a-f]+)/.exec(cloudflareText())?.[1];
const CF_TOKEN = /cfat_[A-Za-z0-9]+/.exec(cloudflareText())?.[0];
const MODEL = process.env.EMBED_MODEL || '@cf/baai/bge-small-en-v1.5';
const COLLECTION = process.env.ZILLIZ_COLLECTION || 'goal_semantic';
const EMBED_BATCH = 100;
const UPSERT_BATCH = 500;
const DEFAULT_LIMIT = 12000;

function cloudflareText() {
  for (const file of [path.resolve(ROOT, '../../Cloudflare.env'), path.resolve(ROOT, '../Cloudflare.env')]) {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      /* next */
    }
  }
  return '';
}

function zillizConfig() {
  const text = readFileSync(path.resolve(ROOT, '../../Zlliz-Vector.env'), 'utf8');
  const apiKey = /API\s*--\s*([0-9a-f]+)/.exec(text)?.[1] || process.env.ZILLIZ_API_KEY;
  const host = /Public Endpoint\s*([^\s]+)/.exec(text)?.[1]?.replace(/:\d+$/, '') || process.env.ZILLIZ_HOST;
  if (!apiKey || !host) {
    console.error('Zilliz credentials not found in Zlliz-Vector.env (API / Public Endpoint).');
    process.exit(1);
  }
  return { apiKey, host: host.replace(/\/$/, '') };
}

const argv = process.argv.slice(2);
const FULL = argv.includes('--full');
const limitAt = argv.indexOf('--limit');
const LIMIT = limitAt >= 0 ? Number(argv[limitAt + 1]) || DEFAULT_LIMIT : DEFAULT_LIMIT;

/** FNV-1a, matching functions/_shared/vector.ts so ids agree with the runtime. */
function zillizId(key) {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

async function zilliz(host, apiKey, endpoint, body) {
  const res = await fetch(`${host}${endpoint}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`${endpoint} → HTTP ${res.status} ${text.slice(0, 160)}`);
  }
  if (!res.ok || (typeof payload.code === 'number' && payload.code !== 0)) {
    throw new Error(`${endpoint} → ${payload.message || 'failed'}${payload.code ? ` (code ${payload.code})` : ''}`);
  }
  return payload;
}

async function embed(texts) {
  const res = await fetch(`${BASE}/ai/run/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${CF_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texts }),
  });
  const payload = await res.json();
  const data = payload.result?.data || [];
  if (data.length !== texts.length) throw new Error(`Workers AI returned ${data.length} embeddings for ${texts.length} texts`);
  for (const v of data) {
    if (v.length !== 384) throw new Error(`Model produced ${v.length}-dimension vectors; 384 required.`);
  }
  return data;
}

/** Ask Zilliz which of these keys it already holds, via a filter on the dynamic zkey. */
async function existingKeys(host, apiKey, keys) {
  const have = new Set();
  // Query by zkey in chunks; Milvus `in` supports up to a few hundred terms.
  const CHUNK = 100;
  for (let i = 0; i < keys.length; i += CHUNK) {
    const chunk = keys.slice(i, i + CHUNK);
    const expr = `zkey in [${chunk.map((k) => `"${k}"`).join(',')}]`;
    const payload = await zilliz(host, apiKey, '/v2/vectordb/entities/query', {
      collectionName: COLLECTION,
      filter: expr,
      outputFields: ['zkey'],
      limit: CHUNK,
    });
    for (const row of payload.data || []) have.add(row.zkey);
  }
  return have;
}

const BASE = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;

function documentText(doc) {
  return [doc.t, (doc.a || []).join(', '), doc.j, (doc.b || '').slice(0, 1200)].filter(Boolean).join('\n');
}

function metadataFor(doc) {
  return {
    t: doc.t,
    a: (doc.a || []).slice(0, 4).join(', '),
    y: doc.y || null,
    j: doc.j || null,
    p: doc.p || null,
    g: (doc.g || []).slice(0, 8),
    b: doc.b || '',
    // The full abstract, not the index's 240-char fragment. Without it the model
    // can cite a paper but never summarise one, which is what the Phase 2
    // proposal's own examples ask for. Zilliz allows 64KB per record.
    abstract: doc.fullAbstract || '',
  };
}

async function main() {
  if (!CF_TOKEN || !ACCOUNT) {
    console.error('Cloudflare credentials not found (Cloudflare.env).');
    process.exit(1);
  }
  const { apiKey, host } = zillizConfig();

  const indexFile = path.join(ROOT, 'public', 'data', 'search-docs.json');
  let docs;
  try {
    docs = JSON.parse(readFileSync(indexFile, 'utf8')).docs || [];
  } catch {
    console.error(`Could not read ${indexFile} — run \`npm run build:search\` first.`);
    process.exit(1);
  }

  // search-docs.json carries only a 240-char abstract fragment for the browser’s
  // keyword index. Zilliz metadata should carry the whole abstract, so join back
  // to the synced records — the model needs the content, not a citation stub.
  const sourceItems = JSON.parse(
    readFileSync(path.join(ROOT, 'src', 'content', 'items', 'all-items.json'), 'utf8'),
  );
  const fullByKey = new Map();
  for (const item of sourceItems) {
    const key = item.zoteroKey || item.id;
    if (key) fullByKey.set(key, item.abstract || item.content || '');
  }
  const enriched = docs.map((d) => ({ ...d, fullAbstract: fullByKey.get(d.i) || '' }));
  const withAbstract = enriched.filter((d) => d.fullAbstract.length > 200).length;
  console.log(`  ${withAbstract} of ${enriched.length} records carry a full abstract`);
  const all = enriched.slice(0, LIMIT);
  console.log(`Loaded ${all.length} searchable item(s); collection ${COLLECTION} at ${host}`);

  const have = FULL ? new Set() : await existingKeys(host, apiKey, all.map((d) => d.i));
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

    for (let j = 0; j < batch.length; j += UPSERT_BATCH) {
      const slice = batch.slice(j, j + UPSERT_BATCH);
      const rows = slice.map((doc, k) => ({
        id: zillizId(doc.i),
        vector: vectors[j + k],
        zkey: doc.i,
        ...metadataFor(doc),
      }));
      await zilliz(host, apiKey, '/v2/vectordb/entities/upsert', { collectionName: COLLECTION, data: rows });
    }

    embedded += batch.length;
    process.stdout.write(`  embedded ${embedded}/${todo.length}\r`);
  }

  console.log(`\nSeeded ${embedded} vector(s) into ${COLLECTION} using ${MODEL}.`);
}

main().catch((err) => {
  console.error(`\nSeeding failed: ${err.message}`);
  process.exit(1);
});