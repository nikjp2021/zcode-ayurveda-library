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

// Cosine similarity calculation
function cosineSimilarity(a, b) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  const norm = Math.sqrt(normA) * Math.sqrt(normB);
  return norm === 0 ? 0 : dotProduct / norm;
}

// Build FlexSearch-compatible index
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
  
  // Load embeddings
  const embeddingsPath = path.join(OUTPUT_DIR, 'embeddings.json');
  let embeddings = [];
  
  try {
    const data = await fs.readFile(embeddingsPath, 'utf-8');
    const embData = JSON.parse(data);
    embeddings = embData.embeddings || [];
    console.log(`Loaded ${embeddings.length} embeddings`);
  } catch {
    console.log('No embeddings found. Run npm run build:embeddings first.');
  }
  
  // Create embedding lookup
  const embeddingMap = new Map(embeddings.map(e => [e.id, e.embedding]));
  
  // Attach embeddings to items
  const itemsWithEmbeddings = items.map(item => ({
    ...item,
    embedding: embeddingMap.get(item.id),
  }));
  
  // Build FlexSearch index documents
  const documents = itemsWithEmbeddings.map((item, index) => ({
    id: item.id,
    zoteroKey: item.zoteroKey,
    title: item.title,
    authors: item.metadata.authors.join(', '),
    tags: item.metadata.tags.join(', '),
    abstract: item.abstract || '',
    content: item.content,
    year: item.metadata.year?.toString() || '',
    publication: item.metadata.publication || '',
    itemType: item.metadata.itemType,
    hasEmbedding: !!item.embedding,
  }));
  
  // Index data for FlexSearch
  // We store a simplified index that FlexSearch can use
  const searchIndex = {
    metadata: {
      totalItems: items.length,
      itemsWithEmbeddings: embeddings.length,
      generatedAt: new Date().toISOString(),
      version: '1.0.0',
    },
    // Documents for FlexSearch
    documents: documents,
    // Pre-computed metadata for filtering
    facets: {
      years: [...new Set(items.map(i => i.metadata.year).filter(Boolean))].sort((a, b) => b - a),
      authors: [...new Set(items.flatMap(i => i.metadata.authors))].sort(),
      tags: [...new Set(items.flatMap(i => i.metadata.tags))].sort(),
      itemTypes: [...new Set(items.map(i => i.metadata.itemType))].sort(),
      publications: [...new Set(items.map(i => i.metadata.publication).filter(Boolean))].sort(),
    },
    // Simple inverted index for basic keyword search
    index: buildInvertedIndex(documents),
  };
  
  // Save search index
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(INDEX_FILE, JSON.stringify(searchIndex, null, 2));
  
  console.log(`\nSearch index saved to: ${INDEX_FILE}`);
  console.log(`  - Total documents: ${documents.length}`);
  console.log(`  - With embeddings: ${embeddings.length}`);
  console.log(`  - File size: ~${Math.round(JSON.stringify(searchIndex).length / 1024 / 1024 * 100) / 100} MB`);
  
  // Also save a minimal version for quick loading
  const minimalIndex = {
    metadata: searchIndex.metadata,
    documents: documents.map(d => ({
      id: d.id,
      title: d.title,
      authors: d.authors,
      year: d.year,
      tags: d.tags,
      itemType: d.itemType,
      hasEmbedding: d.hasEmbedding,
    })),
    facets: searchIndex.facets,
  };
  
  await fs.writeFile(
    path.join(OUTPUT_DIR, 'search-index-min.json'),
    JSON.stringify(minimalIndex)
  );
  
  console.log('\nMinimal index saved (for quick initial load)');
  
  // Build client-side search library
  await buildClientSearch();
}

// Build simple inverted index
function buildInvertedIndex(documents) {
  const index = {};
  const stopWords = new Set(['the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should']);
  
  function tokenize(text) {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word));
  }
  
  documents.forEach((doc, docIndex) => {
    const fields = ['title', 'abstract', 'content', 'authors', 'tags'];
    
    fields.forEach(field => {
      const words = tokenize(doc[field] || '');
      words.forEach(word => {
        if (!index[word]) {
          index[word] = [];
        }
        if (!index[word].includes(doc.id)) {
          index[word].push(doc.id);
        }
      });
    });
  });
  
  return index;
}

// Build client-side search utilities
async function buildClientSearch() {
  const searchLib = `
/**
 * Client-Side Search Library
 * Hybrid search: FlexSearch-style keyword + semantic embeddings
 */

const SEARCH_CONFIG = {
  KEYWORD_WEIGHT: 0.3,
  SEMANTIC_WEIGHT: 0.7,
  DEFAULT_LIMIT: 20,
  MIN_SCORE: 0.1,
};

// Load search index
async function loadSearchIndex() {
  const response = await fetch('/data/search-index-min.json');
  return response.json();
}

// Load full documents
async function loadDocuments() {
  const response = await fetch('/data/search-index.json');
  const data = await response.json();
  return data.documents;
}

// Load embeddings
async function loadEmbeddings() {
  const response = await fetch('/data/embeddings.json');
  const data = await response.json();
  return new Map(data.embeddings.map(e => [e.id, e.embedding]));
}

// Tokenize query
function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 2);
}

// Calculate keyword score
function calculateKeywordScore(query, document) {
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) return 0;
  
  let score = 0;
  const text = ['title', 'abstract', 'content', 'authors', 'tags']
    .map(f => document[f] || '')
    .join(' ')
    .toLowerCase();
  
  queryTerms.forEach(term => {
    // Exact matches in title get highest weight
    if (document.title.toLowerCase().includes(term)) score += 3;
    // Abstract matches
    if (document.abstract.toLowerCase().includes(term)) score += 2;
    // Content matches
    if (document.content.toLowerCase().includes(term)) score += 1;
    // Author/Tag matches
    if (document.authors.toLowerCase().includes(term)) score += 2;
    if (document.tags.toLowerCase().includes(term)) score += 2;
  });
  
  // Normalize to 0-1
  return Math.min(score / (queryTerms.length * 3), 1);
}

// Cosine similarity
function cosineSimilarity(a, b) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  const norm = Math.sqrt(normA) * Math.sqrt(normB);
  return norm === 0 ? 0 : dotProduct / norm;
}

// Search function
export class SearchEngine {
  constructor() {
    this.documents = [];
    this.docMap = new Map();
    this.embeddings = new Map();
