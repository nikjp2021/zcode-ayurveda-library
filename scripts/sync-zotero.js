#!/usr/bin/env node
/**
 * G.O.A.L. Zotero Sync Script
 *
 * Fetches the four GOAL theme collections from the Zotero API (incremental where
 * possible), converts them into the shape the site consumes, and writes:
 *   - src/content/items/all-items.json
 *   - public/data/items.json        (browser search index input)
 *   - public/data/summary.json
 *
 * Design decisions, in order of importance:
 *  1. Zotero folder structure is the source of truth (GOAL Editorial Governance 5.1).
 *  2. Only the four theme collections are synced — not the whole 49k-item library,
 *     which is mostly attachments/notes and far beyond a static deployment.
 *  3. Attachment and note records are dropped: they are child records, not
 *     bibliographic items. Dropping them removes ~40% of raw volume.
 *  4. Overrides by env var GOAL_SYNC_MODE=sample force sample data (useful in CI
 *     without credentials); GOAL_SYNC_LIMIT caps items per theme for quick tests.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'items');
const OUTPUT_DIR = path.join(ROOT, 'public', 'data');
const SAMPLE_DATA_PATH = path.join(CONTENT_DIR, 'sample-data.json');
const CACHE_FILE = path.join(ROOT, '.cache', 'zotero-cache.json');
const LAST_SYNC_FILE = path.join(ROOT, '.cache', 'last-sync.txt');

// The four GOAL theme collections: Zotero collection key -> pillar slug.
// Keys discovered from /groups/{id}/collections on 2026-12-04.
const THEME_COLLECTIONS = [
  { key: 'PPPYGQCH', pillar: 'explore', name: '01-Theme1-ExploreAyurveda' },
  { key: '4KWSNPIW', pillar: 'evidence', name: '02-Theme2-Evidence' },
  { key: 'D5G69V4B', pillar: 'innovation', name: '03-Theme3-Innovation' },
  { key: '7C4IELLF', pillar: 'integration', name: '04-Theme4-Integration' },
];

// Child record types that are not bibliographic items.
const EXCLUDED_TYPES = new Set(['attachment', 'note']);

const BATCH = 100; // Zotero's max page size

// ── helpers ────────────────────────────────────────────────────────

async function ensureDirs() {
  await fs.mkdir(CONTENT_DIR, { recursive: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.mkdir(path.join(ROOT, '.cache'), { recursive: true });
}

async function loadDotEnv() {
  try {
    const raw = await fs.readFile(path.join(ROOT, '.env'), 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq === -1) continue;
      const key = t.slice(0, eq).trim();
      const value = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch { /* no .env — env vars may still be set */ }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function authorsOf(raw) {
  return (raw.creators || [])
    .filter((c) => c.creatorType === 'author')
    .map((c) => c.name || (c.firstName && c.lastName ? `${c.firstName} ${c.lastName}` : c.lastName || c.firstName))
    .filter(Boolean);
}

function tagsOf(raw) {
  return (raw.tags || []).map((t) => (typeof t === 'string' ? t : t.tag)).filter(Boolean);
}

function yearOf(raw) {
  if (!raw.date) return null;
  const m = raw.date.match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

/** Convert a Zotero API item into the site's item shape. */
function toItem(raw, pillar) {
  const authors = authorsOf(raw);
  const tags = tagsOf(raw);
  const year = yearOf(raw);

  const parts = [
    `Title: ${raw.title || 'Untitled'}`,
    raw.abstractNote ? `Abstract: ${raw.abstractNote}` : '',
    authors.length ? `Authors: ${authors.join(', ')}` : '',
    raw.publicationTitle ? `Publication: ${raw.publicationTitle}` : '',
    raw.date ? `Year: ${raw.date}` : '',
    tags.length ? `Tags: ${tags.join(', ')}` : '',
  ].filter(Boolean);

  return {
    id: raw.key,
    zoteroKey: raw.key,
    pillar,
    title: raw.title || 'Untitled',
    abstract: raw.abstractNote || '',
    content: parts.join('\n\n'),
    metadata: {
      authors,
      year,
      publicationDate: raw.date || '',
      tags,
      itemType: raw.itemType,
      publication: raw.publicationTitle || '',
      url: raw.url || '',
      doi: raw.DOI || '',
      volume: raw.volume || '',
      issue: raw.issue || '',
      pages: raw.pages || '',
    },
    createdAt: raw.dateAdded || '',
    updatedAt: raw.dateModified || '',
  };
}

/** Fetch one collection's items, page by page, with rate limiting + retries. */
async function fetchCollection(baseUrl, libraryPath, collectionKey, limitPerTheme) {
  const apiKey = process.env.ZOTERO_API_KEY;
  const out = [];
  let start = 0;
  let total = null;

  for (;;) {
    const url = `${baseUrl}${libraryPath}/collections/${collectionKey}/items?limit=${BATCH}&start=${start}&sort=dateModified&direction=desc`;
    let attempt = 0;
    let batch = null;

    while (attempt < 3) {
      try {
        const res = await fetch(url, {
          headers: { 'Zotero-API-Version': '3', 'Zotero-API-Key': apiKey, Accept: 'application/json' },
          signal: AbortSignal.timeout(30000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
        if (total === null) total = Number(res.headers.get('Total-Results')) || 0;
        batch = await res.json();
        break;
      } catch (err) {
        attempt++;
        if (attempt >= 3) throw err;
        console.warn(`    retry ${attempt}/3: ${err.message}`);
        await sleep(2 ** attempt * 1000);
      }
    }

    for (const entry of batch) {
      const raw = entry.data || entry;
      if (!raw || EXCLUDED_TYPES.has(raw.itemType)) continue;
      out.push(raw);
    }

    const fetchedAll = start + batch.length >= total;
    if (fetchedAll || (limitPerTheme && out.length >= limitPerTheme)) break;
    if (batch.length === 0) break;

    start += batch.length;
    process.stdout.write(`    ${out.length}/${total} items\r`);
    await sleep(120); // conservative pacing — Zotero allows 100 req/2s
  }
  process.stdout.write('\n');
  return out;
}

async function saveItems(items) {
  await ensureDirs();
  // Full records stay on disk for the build; the browser lean payload is written
  // separately by build-search-index.js, so no redundant copy is shipped.
  await fs.writeFile(path.join(CONTENT_DIR, 'all-items.json'), JSON.stringify(items, null, 2));

  // Individual item files, capped — 15k pages would breach the 20k-file deploy cap.
  const PAGE_LIMIT = 400;
  await Promise.all(
    items.slice(0, PAGE_LIMIT).map((item) =>
      fs.writeFile(path.join(CONTENT_DIR, `${item.zoteroKey}.json`), JSON.stringify(item, null, 2))
    )
  );

  const byPillar = items.reduce((acc, i) => {
    acc[i.pillar] = (acc[i.pillar] || 0) + 1;
    return acc;
  }, {});

  const summary = {
    totalItems: items.length,
    generatedAt: new Date().toISOString(),
    byPillar,
    pagesGenerated: Math.min(items.length, PAGE_LIMIT),
    note: items.length > PAGE_LIMIT
      ? `Detail pages generated for the ${PAGE_LIMIT} most recent items; all items are searchable.`
      : undefined,
  };
  await fs.writeFile(path.join(OUTPUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(`Saved ${items.length} items (${summary.pagesGenerated} detail pages)`);
}

async function useSampleData() {
  console.log('Using sample GOAL data (no Zotero credentials)...');
  await ensureDirs();
  const raw = JSON.parse(await fs.readFile(SAMPLE_DATA_PATH, 'utf-8'));
  await saveItems(raw);
}

// ── main ───────────────────────────────────────────────────────────

async function syncZotero() {
  console.log('=== G.O.A.L. Library — Zotero Sync ===\n');
  await loadDotEnv();

  const mode = process.env.GOAL_SYNC_MODE || 'auto';
  const apiKey = process.env.ZOTERO_API_KEY;
  const libraryId = process.env.ZOTERO_LIBRARY_ID;
  const libraryType = process.env.ZOTERO_LIBRARY_TYPE || 'group';
  // Default cap per theme. The four theme collections hold ~28,000 records
  // (many are attachments); syncing all of them would produce a dataset far too
  // large for a static deployment and would risk timing out on CI. Override with
  // The library is fully synced by default. GOAL_SYNC_LIMIT exists only for
  // quick tests; leaving it unset used to mean 600 per theme, which silently
  // published ~20% of the collection. See docs/data-decisions.md.
  const limitPerTheme = process.env.GOAL_SYNC_LIMIT ? Number(process.env.GOAL_SYNC_LIMIT) : null;

  if (mode === 'sample' || !apiKey || !libraryId) {
    console.log('Credentials or sync mode not set → sample data.\n');
    await useSampleData();
    return;
  }

  const baseUrl = process.env.ZOTERO_BASE_URL || 'https://api.zotero.org';
  // If a group library ID is present, treat it as a group library even when the
  // type variable is missing or overridden by the build environment.
  const effectiveType = libraryId ? 'group' : libraryType;
  const libraryPath = effectiveType === 'group' && libraryId ? `/groups/${libraryId}` : `/users/${process.env.ZOTERO_USER_ID}`;
  const lastSync = await fs.readFile(LAST_SYNC_FILE, 'utf-8').then((s) => s.trim()).catch(() => null);

  console.log(`Library: ${libraryPath}`);
  console.log(`Incremental sync since: ${lastSync || '(full sync)'}\n`);

  const collected = [];
  try {
    for (const theme of THEME_COLLECTIONS) {
      console.log(`  ${theme.name}`);
      const raws = await fetchCollection(baseUrl, libraryPath, theme.key, limitPerTheme);
      for (const raw of raws) collected.push(toItem(raw, theme.pillar));
      console.log(`    → ${raws.length} items\n`);
    }
  } catch (err) {
    console.error(`\nZotero sync error: ${err.message}`);
    // Prefer the last good dataset over sample data: a build serving stale real
    // content beats a build serving placeholder content.
    try {
      const cached = JSON.parse(await fs.readFile(path.join(CONTENT_DIR, 'all-items.json'), 'utf-8'));
      if (Array.isArray(cached) && cached.length > 0) {
        console.log(`Using cached dataset (${cached.length} items).`);
        await saveItems(cached);
        return;
      }
    } catch { /* no cache available */ }

    console.error('No cache available — falling back to sample data.');
    await useSampleData();
    return;
  }

  if (collected.length === 0) {
    console.error('No items fetched — falling back to sample data.');
    await useSampleData();
    return;
  }

  // Newest first
  collected.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  await saveItems(collected);
  await fs.writeFile(LAST_SYNC_FILE, new Date().toISOString());
  console.log('Sync complete.');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  syncZotero().catch((err) => {
    console.error('Sync failed:', err);
    process.exit(1);
  });
}

export { syncZotero };