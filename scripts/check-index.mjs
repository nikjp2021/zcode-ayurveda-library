/**
 * Fail the build if the search index does not cover the whole collection.
 *
 * Two of this project's worst bugs were silent truncation: a 600-per-theme sync
 * cap that published 20% of the library, and a 2,500-item seed cap that left the
 * Vectorize fail-over holding a fifth of what Zilliz held. Both looked fine —
 * the pages built, search returned plausible results — and both were only found
 * by counting.
 *
 * Usage:  node scripts/check-index.mjs
 * Exit 0 when the index covers the synced collection; exit 1 with a reason
 * otherwise, so CI or `npm run build:all` stops instead of shipping a subset.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

const items = readJson(path.join(ROOT, 'src', 'content', 'items', 'all-items.json'));
const docs = readJson(path.join(ROOT, 'public', 'data', 'search-docs.json'));

let failures = 0;
const fail = (msg) => {
  console.error(`✗ ${msg}`);
  failures++;
};
const ok = (msg) => console.log(`✓ ${msg}`);

if (!Array.isArray(items) || items.length === 0) {
  fail('src/content/items/all-items.json is missing or empty — run `npm run sync:zotero` first.');
} else if (!docs || !Array.isArray(docs.docs) || docs.docs.length === 0) {
  fail('public/data/search-docs.json is missing or empty — run `npm run build:search` first.');
} else {
  const synced = items.length;
  const indexed = docs.docs.length;

  // The sync pulls from four collections that overlap, so duplicates are expected
  // and dropped. What must NOT happen is the index covering only part of the
  // collection, which is what a limit cap looks like from the outside.
  const unique = new Set(items.map((i) => i.zoteroKey || i.id).filter(Boolean)).size;
  const coverage = indexed / unique;

  if (coverage < 0.99) {
    fail(
      `search index covers ${indexed} of ${unique} unique records (${(coverage * 100).toFixed(1)}%). ` +
        'This is what a stale cap looks like. Check GOAL_SYNC_LIMIT in scripts/sync-zotero.js ' +
        'and DEFAULT_LIMIT in scripts/seed-vectorize.mjs / scripts/seed-zilliz.mjs.',
    );
  } else {
    ok(`search index covers all ${indexed} unique records (from ${synced} synced).`);
  }

  // Every doc must carry the fields the UI renders and filters on.
  const required = ['i', 't'];
  const missing = docs.docs.filter((d) => required.some((k) => !d[k])).length;
  if (missing > 0) {
    fail(`${missing} record(s) in the index are missing ${required.join(' or ')}.`);
  } else {
    ok('every indexed record carries its key and title.');
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nIndex checks passed.');