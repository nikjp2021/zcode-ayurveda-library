#!/usr/bin/env node
/**
 * Build Search Index Script
 * Creates FlexSearch index for fast client-side keyword search
 * Generates hybrid search metadata
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, '..', 'src', 'content', 'items');
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'data');
const INDEX_FILE = path.join(OUTPUT_DIR, 'search-index.json');

// Build FlexSearch-compatible inverted index
async function buildSearchIndex() {
  console.log('=== Building Search Index ===\n');
  
  // Load items
  const itemsPath = path.join(CONTENT_DIR, 'all-items.json');
  let items = [];
  
  try {
    const data = await fs.readFile(itemsPath, 'utf-8');
    items = JSON.parse(data);
  } catch (error) {
    console.error('No items found. Run npm run sync:zotero first.');
    process.exit(1);
  }
  
  console.log(`Loaded ${items.length} items`);
  
  // Build inverted index for keyword search
  const index = {
    documents: [],
    inverted: {},
    metadata: {
      totalItems: items.length,
      generatedAt: new Date().toISOString(),
    }
  };
  
  // Tokenize and index each document
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const doc = {
      id: item.zoteroKey || item.id,
      title: item.title,
      abstract: item.abstract || '',
      authors: item.metadata?.authors || item.authors || [],
      tags: item.metadata?.tags || item.tags || [],
      year: item.metadata?.year || item.year,
      publication: item.metadata?.publication || '',
    };
    
    index.documents.push(doc);
    
    // Index title (high weight)
    const titleTokens = tokenize(item.title);
    for (const token of titleTokens) {
      addToIndex(index.inverted, token, i, 'title');
    }
    
    // Index abstract (medium weight)
    if (item.abstract) {
      const abstractTokens = tokenize(item.abstract);
      for (const token of abstractTokens) {
        addToIndex(index.inverted, token, i, 'abstract');
      }
    }
    
    // Index authors (high weight)
    const authors = item.metadata?.authors || item.authors || [];
    for (const author of authors) {
      const authorTokens = tokenize(author);
      for (const token of authorTokens) {
        addToIndex(index.inverted, token, i, 'author');
      }
    }
    
    // Index tags (high weight)
    const tags = item.metadata?.tags || item.tags || [];
    for (const tag of tags) {
      const tagTokens = tokenize(tag);
      for (const token of tagTokens) {
        addToIndex(index.inverted, token, i, 'tag');
      }
    }
  }
  
  // Save index
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(INDEX_FILE, JSON.stringify(index, null, 2));
  
  console.log(`\nIndex built successfully!`);
  console.log(`  - Documents: ${index.documents.length}`);
  console.log(`  - Unique terms: ${Object.keys(index.inverted).length}`);
  console.log(`  - Output: ${INDEX_FILE}`);
  console.log('\nNext step: Run npm run build');
}

// Simple tokenization function
function tokenize(text) {
  if (!text) return [];
  
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 2)
    .filter(t => !isStopWord(t));
}

// Add term to inverted index with field type
function addToIndex(inverted, term, docIndex, field) {
  if (!inverted[term]) {
    inverted[term] = [];
  }
  
  const existing = inverted[term].find(e => e.doc === docIndex);
  if (existing) {
    existing.fields.push(field);
  } else {
    inverted[term].push({
      doc: docIndex,
      fields: [field]
    });
  }
}

// Common English stop words
function isStopWord(word) {
  const stopWords = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'of', 'on', 'at', 'to', 'for',
    'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'have',
    'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
    'this', 'that', 'these', 'those', 'it', 'its', 'as', 'if', 'than', 'so',
    'such', 'what', 'which', 'who', 'when', 'where', 'why', 'how'
  ]);
  return stopWords.has(word);
}

// Run if executed directly
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  buildSearchIndex().catch(error => {
    console.error('Build failed:', error);
    process.exit(1);
  });
}

export { buildSearchIndex };
