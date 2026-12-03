#!/usr/bin/env node
/**
 * Embedding Generator Script
 * Generates embeddings at BUILD TIME using Xenova/transformers
 * Embeddings stored as JSON for static deployment
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.join(__dirname, '..', 'src', 'content', 'items');
const OUTPUT_DIR = path.join(__dirname, '..', 'public', 'data');
const EMBEDDINGS_FILE = path.join(OUTPUT_DIR, 'embeddings.json');

// Check if Xenova/transformers is available
async function loadEmbeddingModel() {
  try {
    // Use dynamic import for ES module compatibility
    const { pipeline, env } = await import('@xenova/transformers');
    
    // Allow local and remote models
    env.allowLocalModels = true;
    env.allowRemoteModels = true;
    
    // Use smaller model for faster builds
    const modelName = process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2';
    console.log(`Loading embedding model: ${modelName}`);
    
    const extractor = await pipeline('feature-extraction', modelName, {
      quantized: true, // Smaller model size
      revision: 'main',
    });
    
    console.log('Model loaded successfully!');
    return extractor;
  } catch (error) {
    console.error('Failed to load embedding model:', error.message);
    console.error('Make sure @xenova/transformers is installed:');
    console.error('  npm install @xenova/transformers');
    throw error;
  }
}

// Generate embedding for text
async function generateEmbedding(extractor, text) {
  // Truncate long text (token limit consideration)
  // ~4 chars per token, 512 token limit = ~2048 chars
  const maxChars = 2000;
  const truncatedText = text.length > maxChars ? text.slice(0, maxChars) + '...' : text;

  const output = await extractor(truncatedText, {
    pooling: 'mean',
    normalize: true,
  });

  // Convert to regular array
  return Array.from(output.data);
}

// Process items in batches
async function processBatch(extractor, items, startIdx, batchSize) {
  const batch = items.slice(startIdx, startIdx + batchSize);
  const embeddings = [];
  
  for (let i = 0; i < batch.length; i++) {
    const item = batch[i];
    const idx = startIdx + i;
    
    try {
      const embedding = await generateEmbedding(extractor, item.content);
      embeddings.push({
        id: item.id,
        zoteroKey: item.zoteroKey,
        embedding: embedding,
      });
      
      process.stdout.write(`\r  Processing ${idx + 1}/${items.length}... (${Math.round(((idx + 1) / items.length) * 100)}%)`);
      
      // Log progress every 10 items
      if ((idx + 1) % 10 === 0) {
        console.log(`\r  Processed ${idx + 1}/${items.length} items`);
      }
    } catch (error) {
      console.error(`\nFailed to embed ${item.id}:`, error.message);
    }
  }
  
  return embeddings;
}

// Generate embeddings for all items
async function generateEmbeddings() {
  console.log('=== Embedding Generator ===\n');
  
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
  
  console.log(`Found ${items.length} items to embed\n`);
  
  // Load existing embeddings (for incremental updates)
  let existingEmbeddings = [];
  try {
    const data = await fs.readFile(EMBEDDINGS_FILE, 'utf-8');
    const existing = JSON.parse(data);
    existingEmbeddings = existing.embeddings || [];
    console.log(`Loaded ${existingEmbeddings.length} existing embeddings`);
  } catch {
    console.log('No existing embeddings found. Starting fresh.');
  }
  
  // Create map of existing embeddings
  const embeddingMap = new Map(existingEmbeddings.map(e => [e.id, e]));
  
  // Check which items need embeddings (new or updated)
  const itemsNeedingEmbedding = items.filter(item => {
    const existing = embeddingMap.get(item.id);
    if (!existing) return true; // New item
    // Compare updatedAt to check if item changed
    return item.updatedAt !== (existing.updatedAt || item.updatedAt);
  });
  
  if (itemsNeedingEmbedding.length === 0) {
    console.log('All items already have embeddings. Nothing to do.');
    return;
  }
  
  console.log(`${itemsNeedingEmbedding.length} items need embeddings\n`);
  
  // Load model
  const extractor = await loadEmbeddingModel();
  
  // Process in batches
  const batchSize = 10; // Small batch for memory efficiency
  const newEmbeddings = [];
  
  for (let i = 0; i < itemsNeedingEmbedding.length; i += batchSize) {
    const batchEmbeddings = await processBatch(
      extractor,
      itemsNeedingEmbedding,
      i,
      batchSize
    );
    newEmbeddings.push(...batchEmbeddings);
    
    // Update map with new embeddings
    for (const emb of batchEmbeddings) {
      embeddingMap.set(emb.id, emb);
    }
    
    // Periodically save progress
    if (i % 50 === 0 && i > 0) {
      await saveEmbeddings(embeddingMap, items);
      console.log('  (checkpoint saved)');
    }
  }
  
  console.log('\n');
  
  // Save final embeddings
  await saveEmbeddings(embeddingMap, items);
  
  console.log('\nEmbedding generation complete!');
  console.log(`  - Total items: ${items.length}`);
  console.log(`  - New/changed embeddings: ${itemsNeedingEmbedding.length}`);
}

// Save embeddings to file
async function saveEmbeddings(embeddingMap, items) {
  const allEmbeddings = items
    .map(item => embeddingMap.get(item.id))
    .filter(Boolean);
  
  const output = {
    metadata: {
      model: process.env.EMBEDDING_MODEL || 'Xenova/all-MiniLM-L6-v2',
      dimension: 384,
      generatedAt: new Date().toISOString(),
      totalItems: allEmbeddings.length,
    },
    embeddings: allEmbeddings,
  };
  
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(EMBEDDINGS_FILE, JSON.stringify(output, null, 2));
  
  // Also save as compressed binary for production
  // (Not implemented here, but could be added for size optimization)
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  generateEmbeddings().catch(error => {
    console.error('Embedding generation failed:', error);
    process.exit(1);
  });
}

export { generateEmbeddings };
