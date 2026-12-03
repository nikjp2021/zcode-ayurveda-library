#!/usr/bin/env node
/**
 * Zotero Sync Script
 * - If ZOTERO_API_KEY and ZOTERO_USER_ID are set → fetch from real Zotero library
 * - Otherwise → use sample data from sample-data.json
 * Always produces:
 *   - src/content/items/all-items.json
 *   - public/data/items.json
 *   - public/data/summary.json
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, '..', 'src', 'content', 'items');
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'data');
const SAMPLE_DATA_PATH = path.join(CONTENT_DIR, 'sample-data.json');

async function ensureDirs() {
  await fs.mkdir(CONTENT_DIR, { recursive: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

function normalizeItem(raw, isSample = false) {
  if (isSample) {
    return {
      ...raw,
      metadata: {
        ...raw.metadata,
        itemType: raw.metadata?.itemType || 'journalArticle',
        authors: raw.metadata?.authors || raw.authors || [],
        tags: raw.metadata?.tags || raw.tags || [],
        year: raw.metadata?.year || raw.year,
      }
    };
  }

  const authors = (raw.creators || [])
    .filter(c => c.creatorType === 'author')
    .map(c => c.name || (c.firstName && c.lastName ? `${c.firstName} ${c.lastName}` : c.lastName || c.firstName))
    .filter(Boolean);

  const tags = (raw.tags || []).map(t => typeof t === 'string' ? t : t.tag);

  let year = null;
  if (raw.date) {
    const yearMatch = raw.date.match(/(\d{4})/);
    if (yearMatch) year = parseInt(yearMatch[1], 10);
  }

  const contentParts = [
    `Title: ${raw.title || 'Untitled'}`,
    raw.abstractNote ? `Abstract: ${raw.abstractNote}` : '',
    authors.length > 0 ? `Authors: ${authors.join(', ')}` : '',
    raw.publicationTitle ? `Publication: ${raw.publicationTitle}` : '',
    raw.date ? `Year: ${raw.date}` : '',
    tags.length > 0 ? `Tags: ${tags.join(', ')}` : '',
    raw.extra || '',
  ].filter(Boolean);

  return {
    id: `zotero-${raw.key}`,
    zoteroKey: raw.key,
    title: raw.title || 'Untitled',
    abstract: raw.abstractNote || '',
    content: contentParts.join('\n\n'),
    metadata: {
      authors,
      publicationDate: raw.date,
      year,
      tags,
      itemType: raw.itemType || 'journalArticle',
      url: raw.url,
      doi: raw.DOI,
      publication: raw.publicationTitle,
      volume: raw.volume,
      issue: raw.issue,
      pages: raw.pages,
    },
    createdAt: raw.dateAdded || new Date().toISOString(),
    updatedAt: raw.dateModified || new Date().toISOString(),
  };
}

async function saveItems(items) {
  await ensureDirs();

  const itemsPath = path.join(CONTENT_DIR, 'all-items.json');
  await fs.writeFile(itemsPath, JSON.stringify(items, null, 2));

  const publicPath = path.join(OUTPUT_DIR, 'items.json');
  await fs.writeFile(publicPath, JSON.stringify(items, null, 2));

  await Promise.all(items.map(async (item) => {
    const itemPath = path.join(CONTENT_DIR, `${item.zoteroKey}.json`);
    await fs.writeFile(itemPath, JSON.stringify(item, null, 2));
  }));

  const summary = {
    totalItems: items.length,
    generatedAt: new Date().toISOString(),
    byType: items.reduce((acc, item) => {
      const type = item.metadata?.itemType || 'unknown';
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {}),
    byYear: items.reduce((acc, item) => {
      const year = item.metadata?.year;
      if (year) acc[year] = (acc[year] || 0) + 1;
      return acc;
    }, {}),
    authors: [...new Set(items.flatMap(i => i.metadata?.authors || []))].sort(),
    tags: [...new Set(items.flatMap(i => i.metadata?.tags || []))].sort(),
  };

  await fs.writeFile(
    path.join(OUTPUT_DIR, 'summary.json'),
    JSON.stringify(summary, null, 2)
  );

  console.log(`Saved ${items.length} items`);
}

async function useSampleData() {
  console.log('Using sample Ayurveda data (no Zotero credentials provided)...');
  await ensureDirs();

  const data = await fs.readFile(SAMPLE_DATA_PATH, 'utf-8');
  const rawItems = JSON.parse(data);
  const items = rawItems.map(item => normalizeItem(item, true));

  await saveItems(items);
  console.log('Sample data loaded successfully.');
}

async function syncFromZotero(config) {
  const { ZoteroClient, ZoteroCache } = await import('./zotero-client.js');
  const client = new ZoteroClient(config);
  const cache = new ZoteroCache();

  const lastSync = await cache.getLastSync();
  if (lastSync) {
    console.log(`Incremental sync since ${lastSync}`);
  } else {
    console.log('No previous sync found — performing full sync.');
  }

  // Existing items keyed by Zotero key, so incremental sync merges instead of replaces
  const existing = await cache.load();
  const itemMap = new Map((existing.items || []).map((i) => [i.zoteroKey, i]));

  let fetched = 0;
  let updated = 0;

  try {
    for await (const batch of client.fetchAllPages({ since: lastSync || undefined })) {
      for (const entry of batch) {
        const raw = entry.data || entry;
        if (!raw || !raw.key) continue;
        fetched++;
        const previous = itemMap.get(raw.key);
        if (!previous || previous.updatedAt !== (raw.dateModified || previous.updatedAt)) {
          itemMap.set(raw.key, normalizeItem(raw));
          updated++;
        }
      }
      console.log(`  processed ${fetched} items...`);
    }
  } catch (err) {
    // A failed sync must never strand the site without content
    console.error(`\nZotero sync error: ${err.message}`);
    if (itemMap.size === 0) {
      console.log('No cached items available — falling back to sample data.');
      await useSampleData();
      return;
    }
    console.log(`Continuing with ${itemMap.size} cached items.`);
  }

  const items = Array.from(itemMap.values());
  items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

  await saveItems(items);
  await cache.save({ items, lastSync: new Date().toISOString() });
  await cache.setLastSync(new Date().toISOString());

  console.log(`\nSync complete — new/updated: ${updated}, total: ${items.length}`);
}

async function syncZotero() {
  console.log('=== Zcode Library - Zotero Sync ===\n');

  const config = {
    apiKey: process.env.ZOTERO_API_KEY,
    userId: process.env.ZOTERO_USER_ID,
    libraryId: process.env.ZOTERO_LIBRARY_ID,
    libraryType: process.env.ZOTERO_LIBRARY_TYPE || 'user',
    baseUrl: process.env.ZOTERO_BASE_URL || 'https://api.zotero.org',
  };

  if (!config.apiKey || !config.userId) {
    await useSampleData();
    return;
  }

  await syncFromZotero(config);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  syncZotero().catch(err => {
    console.error('Sync failed:', err);
    process.exit(1);
  });
}

export { syncZotero };