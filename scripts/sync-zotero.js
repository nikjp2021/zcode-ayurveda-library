#!/usr/bin/env node
/**
 * Zotero Sync Script
 * Fetches content with incremental sync support
 * Falls back to sample data if credentials not provided (for demo/prototyping)
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, '..', 'src', 'content', 'items');
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'data');

// Sample data path
const SAMPLE_DATA_PATH = path.join(CONTENT_DIR, 'sample-data.json');

// Ensure directories exist
async function ensureDirs() {
  await fs.mkdir(CONTENT_DIR, { recursive: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

// Convert Zotero item to embedded format
function convertToEmbedded(item) {
  const authors = (item.creators || [])
    .filter(c => c.creatorType === 'author')
    .map(c => c.name || (c.firstName && c.lastName ? `${c.firstName} ${c.lastName}` : c.lastName || c.firstName))
    .filter(Boolean);

  const tags = (item.tags || []).map(t => typeof t === 'string' ? t : t.tag);
  
  // Build full text content for embedding
  const contentParts = [
    `Title: ${item.title || 'Untitled'}`,
    item.abstractNote ? `Abstract: ${item.abstractNote}` : '',
    authors.length > 0 ? `Authors: ${authors.join(', ')}` : '',
    item.publicationTitle ? `Publication: ${item.publicationTitle}` : '',
    item.date ? `Year: ${item.date}` : '',
    tags.length > 0 ? `Tags: ${tags.join(', ')}` : '',
    item.extra || '',
  ].filter(Boolean);

  const content = contentParts.join('\n\n');
  
  // Extract year from date
  let year = null;
  if (item.date) {
    const yearMatch = item.date.match(/(\d{4})/);
    if (yearMatch) year = parseInt(yearMatch[1], 10);
  }

  return {
    id: `zotero-${item.key}`,
    zoteroKey: item.key,
    title: item.title || 'Untitled',
    content: content,
    abstract: item.abstractNote || '',
    metadata: {
      authors,
      publicationDate: item.date,
      year,
      tags,
      itemType: item.itemType,
      url: item.url,
      doi: item.DOI,
      publication: item.publicationTitle,
      volume: item.volume,
      issue: item.issue,
      pages: item.pages,
    },
    createdAt: item.dateAdded || new Date().toISOString(),
    updatedAt: item.dateModified || new Date().toISOString(),
  };
}

// Save items to JSON files
async function saveItems(items) {
  // Save all items as one file for easy loading
  const itemsPath = path.join(CONTENT_DIR, 'all-items.json');
  await fs.writeFile(itemsPath, JSON.stringify(items, null, 2));
  
  // Also save to public directory for runtime access
  const publicPath = path.join(OUTPUT_DIR, 'items.json');
  await fs.writeFile(publicPath, JSON.stringify(items, null, 2));
  
  // Save individual item files for detail pages
  await Promise.all(items.map(async (item) => {
    const itemPath = path.join(CONTENT_DIR, `${item.zoteroKey}.json`);
    await fs.writeFile(itemPath, JSON.stringify(item, null, 2));
  }));
  
  // Save summary
  const summary = {
    totalItems: items.length,
    generatedAt: new Date().toISOString(),
    byType: items.reduce((acc, item) => {
      const type = item.metadata.itemType;
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {}),
    byYear: items.reduce((acc, item) => {
      const year = item.metadata.year;
      if (year) {
        acc[year] = (acc[year] || 0) + 1;
      }
      return acc;
    }, {}),
    authors: [...new Set(items.flatMap(i => i.metadata.authors))].sort(),
    tags: [...new Set(items.flatMap(i => i.metadata.tags))].sort(),
  };
  
  await fs.writeFile(
    path.join(OUTPUT_DIR, 'summary.json'),
    JSON.stringify(summary, null, 2)
  );
  
  console.log(`Saved ${items.length} items`);
}

// Save items directly (without transform)
async function saveSampleItems(items) {
  // Ensure items have proper metadata structure
  const normalizedItems = items.map(item => ({
    ...item,
    metadata: {
      ...item.metadata,
      itemType: item.metadata?.itemType || 'journalArticle',
      authors: item.metadata?.authors || item.authors || [],
      tags: item.metadata?.tags || item.tags || [],
    }
  }));
  
  // Save all items as one file for easy loading
  const itemsPath = path.join(CONTENT_DIR, 'all-items.json');
  await fs.writeFile(itemsPath, JSON.stringify(normalizedItems, null, 2));
  
  // Also save to public directory for runtime access
  const publicPath = path.join(OUTPUT_DIR, 'items.json');
  await fs.writeFile(publicPath, JSON.stringify(normalizedItems, null, 2));
  
  // Save individual item files for detail pages
  await Promise.all(normalizedItems.map(async (item) => {
    const itemPath = path.join(CONTENT_DIR, `${item.zoteroKey}.json`);
    await fs.writeFile(itemPath, JSON.stringify(item, null, 2));
  }));
  
  // Save summary
  const summary = {
    totalItems: normalizedItems.length,
    generatedAt: new Date().toISOString(),
    byType: normalizedItems.reduce((acc, item) => {
      const type = item.metadata?.itemType || 'unknown';
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {}),
    byYear: normalizedItems.reduce((acc, item) => {
      const year = item.metadata?.year || item.year;
      if (year) {
        acc[year] = (acc[year] || 0) + 1;
      }
      return acc;
    }, {}),
    authors: [...new Set(normalizedItems.flatMap(i => i.metadata?.authors || []))].sort(),
    tags: [...new Set(normalizedItems.flatMap(i => i.metadata?.tags || []))].sort(),
  };
  
  await fs.writeFile(
    path.join(OUTPUT_DIR, 'summary.json'),
    JSON.stringify(summary, null, 2)
  );
  
  console.log(`Saved ${normalizedItems.length} items`);
}

// Use sample data fallback
async function useSampleData() {
  console.log('Using sample Ayurveda data for demonstration...\n');
  await ensureDirs();
  
  try {
    const data = await fs.readFile(SAMPLE_DATA_PATH, 'utf-8');
    const items = JSON.parse(data);
    console.log(`Loaded ${items.length} sample items\n`);
    
    await saveSampleItems(items);
    console.log('\nFiles saved:');
    console.log('  - src/content/items/all-items.json');
    console.log('  - public/data/items.json');
    console.log('  - public/data/summary.json');
    console.log('\nNext step: Run npm run build:search');
  } catch (error) {
    console.error('Failed to load sample data:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Main sync function
async function syncZotero() {
  console.log('=== Zcode Library - Zotero Sync ===\n');
  
  // Load environment variables
  const config = {
    apiKey: process.env.ZOTERO_API_KEY,
    userId: process.env.ZOTERO_USER_ID,
    libraryId: process.env.ZOTERO_LIBRARY_ID,
    libraryType: process.env.ZOTERO_LIBRARY_TYPE || 'user',
    baseUrl: process.env.ZOTERO_BASE_URL || 'https://api.zotero.org',
  };
  
  // Check if credentials are set
  if (!config.apiKey || !config.userId) {
    console.log('Note: ZOTERO_API_KEY not set. Using sample data...');
    console.log('(Set credentials to fetch from your real Zotero library)\n');
    await useSampleData();
    return;
  }
  
  await ensureDirs();
  
  const client = new ZoteroClient(config);
  const cache = new ZoteroCache();
  
  // Check for incremental sync
  const lastSync = await cache.getLastSync();
  if (lastSync) {
    console.log(`Last sync: ${lastSync}`);
    console.log('Performing incremental sync...\n');
  } else {
    console.log('No previous sync found. Performing full sync...\n');
  }
  
  // Load existing items
  const existingItems = await cache.load();
  const itemMap = new Map(existingItems.items.map(i => [i.zoteroKey, i]));
  
  // Fetch new/updated items
  const updatedItems = [];
  let totalFetched = 0;
  
  try {
    for await (const batch of client.fetchAllPages({ since: lastSync })) {
      for (const item of batch) {
        if (item.data) {
          const embedded = convertToEmbedded(item.data);
          itemMap.set(embedded.zoteroKey, embedded);
          updatedItems.push(embedded);
        }
      }
      totalFetched += batch.length;
      console.log(`  Processed ${totalFetched} items...`);
    }
  } catch (error) {
    console.error(`\nSync error: ${error.message}`);
    if (updatedItems.length === 0) {
      console.error('No items fetched. Aborting.');
      process.exit(1);
    }
    console.log(`Continuing with ${updatedItems.length} fetched items...`);
  }
  
  // Convert map back to array
  const allItems = Array.from(itemMap.values());
  
  // Sort by date added (newest first)
  allItems.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  
  console.log(`\nSync complete!`);
  console.log(`  - New/updated: ${updatedItems.length}`);
  console.log(`  - Total in library: ${allItems.length}`);
  
  // Save everything
  await saveItems(allItems);
  await cache.save({ items: allItems });
  await cache.setLastSync(new Date().toISOString());
  
  console.log('\nFiles saved:');
  console.log(`  - src/content/items/all-items.json`);
  console.log(`  - public/data/items.json`);
  console.log(`  - public/data/summary.json`);
  console.log('\nNext step: Run npm run build:embeddings');
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  syncZotero().catch(error => {
    console.error('Sync failed:', error);
    process.exit(1);
  });
}

export { syncZotero, convertToEmbedded };
