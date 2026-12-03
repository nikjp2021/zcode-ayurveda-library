#!/usr/bin/env node
/**
 * Build the browser search index for G.O.A.L.
 *
 * Emits a LEAN payload to public/data/search-index.json:
 *   - docs:      short-key records for every synced item (no embedding text)
 *   - inverted:  keyword index for instant client-side search
 *   - facets:    pillar / year / tag facets for the filter UI
 *
 * The full records (with embedding `content`) stay in
 * src/content/items/all-items.json, which is used at build time and is NOT
 * shipped to the browser.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'items');
const OUTPUT_DIR = path.join(ROOT, 'public', 'data');
const INDEX_FILE = path.join(OUTPUT_DIR, 'search-index.json');

const ABSTRACT_MAX = 240; // chars kept in the lean payload

const STOP = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'were', 'have', 'has', 'been',
  'using', 'based', 'among', 'their', 'which', 'when', 'where', 'while', 'also', 'into',
  'such', 'than', 'then', 'them', 'they', 'our', 'its', 'per', 'via', 'not', 'but', 'can',
  'may', 'these', 'those', 'after', 'before', 'between', 'during', 'both', 'each', 'more',
  'most', 'other', 'some', 'only', 'over', 'under', 'within', 'without', 'across',
]);

function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter((t) => t.length >= 2 && !STOP.has(t));
}

/** Lean record — short keys keep the payload small. */
function toLean(item) {
  return {
    i: item.zoteroKey || item.id,
    t: (item.title || '').slice(0, 300),
    a: (item.metadata?.authors || []).slice(0, 6),
    y: item.metadata?.year ?? null,
    j: (item.metadata?.publication || '').slice(0, 120),
    g: (item.metadata?.tags || []).slice(0, 12),
    p: item.pillar || null,
    d: item.metadata?.doi || '',
    u: item.metadata?.url || '',
    b: (item.abstract || '').slice(0, ABSTRACT_MAX),
  };
}

async function buildSearchIndex() {
  console.log('=== Building search index ===\n');

  let items = [];
  try {
    items = JSON.parse(await fs.readFile(path.join(CONTENT_DIR, 'all-items.json'), 'utf-8'));
  } catch {
    console.error('No items found. Run `npm run sync:zotero` first.');
    process.exit(1);
  }
  console.log(`Loaded ${items.length} items`);

  const docs = items.map(toLean);
  const inverted = {};

  const add = (token, docIdx, weight) => {
    if (!inverted[token]) inverted[token] = [];
    inverted[token].push(docIdx);
  };

  for (let i = 0; i < docs.length; i++) {
    const d = docs[i];
    for (const tok of tokenize(d.t)) add(tok, i, 3); // title — highest weight
    for (const a of d.a) for (const tok of tokenize(a)) add(tok, i, 2); // authors
    for (const g of d.g) for (const tok of tokenize(g)) add(tok, i, 2); // tags
    for (const tok of tokenize(d.b).slice(0, 60)) add(tok, i, 1); // abstract
    for (const tok of tokenize(d.j).slice(0, 20)) add(tok, i, 1); // journal
  }

  // Facets
  const pillarCounts = {};
  const yearCounts = {};
  const tagCounts = {};
  for (const d of docs) {
    if (d.p) pillarCounts[d.p] = (pillarCounts[d.p] || 0) + 1;
    if (d.y) yearCounts[d.y] = (yearCounts[d.y] || 0) + 1;
    for (const g of d.g) tagCounts[g] = (tagCounts[g] || 0) + 1;
  }

  const payload = {
    meta: {
      generatedAt: new Date().toISOString(),
      total: docs.length,
      model: process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2',
    },
    facets: {
      pillars: Object.entries(pillarCounts).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v),
      years: Object.entries(yearCounts).map(([k, v]) => ({ k: Number(k), v })).sort((a, b) => b.k - a.k),
      tags: Object.entries(tagCounts).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v).slice(0, 120),
    },
    docs,
    inverted,
  };

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(INDEX_FILE, JSON.stringify(payload));

  const bytes = (await fs.stat(INDEX_FILE)).size;
  console.log(`\nIndex built: ${docs.length} docs, ${Object.keys(inverted).length} terms`);
  console.log(`Payload size: ${(bytes / 1024 / 1024).toFixed(2)} MB → ${INDEX_FILE}`);
  if (bytes > 2_500_000) {
    console.warn('WARNING: payload exceeds 2.5 MB — consider lowering GOAL_SYNC_LIMIT.');
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  buildSearchIndex().catch((err) => {
    console.error('Index build failed:', err);
    process.exit(1);
  });
}

export { buildSearchIndex };