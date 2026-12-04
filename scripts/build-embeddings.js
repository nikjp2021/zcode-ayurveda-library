/*
 * Retired 2026-12-04.
 *
 * Semantic search is served from Cloudflare Vectorize (or Pinecone); the
 * @xenova/transformers MiniLM index this script produced is no longer read by
 * the site. It also could not run in the browser: Vite can neither externalise
 * @xenova/transformers (emits an unresolvable bare import) nor bundle it
 * (onnxruntime-web then throws "importModule is not defined"). See
 * src/components/SearchComponent.astro and astro.config.mjs.
 *
 * Kept for its record of the Zotero pull; the original file is in git history.
 */
#!/usr/bin/env node
/**
 * Embedding Generator Script
 *
 * Generates 384-dimension embeddings at BUILD TIME using @xenova/transformers
 * (Xenova/all-MiniLM-L6-v2) and writes them to public/data/embeddings.json
 * for client-side semantic search in a fully static deployment.
 *
 * FAIL-SAFE: embeddings are an enhancement, not a requirement. If the model
 * package or weights are unavailable, this writes an empty index and exits 0
 * so the static site build can never be blocked by this step.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, '..', 'src', 'content', 'items');
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'data');
const EMBEDDINGS_FILE = path.join(OUTPUT_DIR, 'embeddings.json');

const MODEL = process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2';
const DIMENSION = 384;
const MAX_CHARS = 2000; // ~512 token limit for MiniLM

async function loadModel() {
  const { pipeline, env } = await import('@xenova/transformers');
  env.allowLocalModels = true;
  env.allowRemoteModels = true;
  return pipeline('feature-extraction', MODEL, { quantized: true, revision: 'main' });
}

async function embed(extractor, text) {
  const truncated = text.length > MAX_CHARS ? text.slice(0, MAX_CHARS) : text;
  const out = await extractor(truncated, { pooling: 'mean', normalize: true });
  // Round to 3 decimals — cosine similarity is insensitive to this and it
  // shrinks the shipped payload by roughly 40%.
  return Array.from(out.data, (v) => Math.round(v * 1000) / 1000);
}

async function writeIndex(embeddings, totalItems, note) {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(
    EMBEDDINGS_FILE,
    JSON.stringify(
      {
        metadata: {
          model: MODEL,
          dimension: DIMENSION,
          generatedAt: new Date().toISOString(),
          totalItems,
          ...(note ? { note } : {}),
        },
        embeddings,
      },
      null,
      2
    )
  );
}

async function generateEmbeddings() {
  console.log('=== Embedding Generator ===\n');

  let items = [];
  try {
    items = JSON.parse(await fs.readFile(path.join(CONTENT_DIR, 'all-items.json'), 'utf-8'));
  } catch {
    console.error('No items found. Run `npm run sync:zotero` first.');
    await writeIndex([], 0, 'no-items');
    return;
  }

  console.log(`Model: ${MODEL} (${DIMENSION} dims)`);
  console.log(`Items: ${items.length}`);

  let extractor;
  try {
    extractor = await loadModel();
    console.log('Model loaded.\n');
  } catch (err) {
    // Non-fatal: static build continues without embeddings
    console.warn(`WARNING: could not load embedding model (${err.message}).`);
    console.warn('Continuing without embeddings. Install with: npm i @xenova/transformers');
    await writeIndex([], items.length, 'model-unavailable');
    return;
  }

  // Incremental: reuse embeddings for unchanged items
  let existing = [];
  try {
    existing = (JSON.parse(await fs.readFile(EMBEDDINGS_FILE, 'utf-8'))).embeddings || [];
  } catch { /* first run */ }
  const known = new Map(existing.map((e) => [e.id, e]));

  // Bound the vector payload. Every item is searchable by keyword; the
  // semantic layer covers the most recent MAX_ITEMS records.
  const MAX_ITEMS = Number(process.env.EMBEDDING_MAX_ITEMS || 800);
  const targets = items.slice(0, MAX_ITEMS);

  const results = [];
  for (let i = 0; i < targets.length; i++) {
    const item = targets[i];
    const key = item.zoteroKey || item.id;
    try {
      if (!known.has(key)) {
        known.set(key, { id: key, zoteroKey: item.zoteroKey, embedding: await embed(extractor, item.content || item.title || '') });
      }
      results.push(known.get(key));
      if ((i + 1) % 10 === 0 || i + 1 === items.length) {
        console.log(`  ${i + 1}/${items.length}`);
      }
    } catch (err) {
      console.warn(`  skipped ${key}: ${err.message}`);
    }
  }

  await writeIndex(results, items.length);
  console.log(`\nDone. ${results.length} embeddings written to ${path.relative(process.cwd(), EMBEDDINGS_FILE)}`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  generateEmbeddings().catch((err) => {
    // Absolute last resort: never break the build
    console.warn(`WARNING: embedding generation failed (${err.message}).`);
    writeIndex([], 0, 'error').finally(() => process.exit(0));
  });
}

export { generateEmbeddings };