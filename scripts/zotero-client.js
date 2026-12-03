/**
 * Zotero API Client with caching and timeout handling
 * Addresses the 90-second timeout issue
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, '..', '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'zotero-cache.json');
const LAST_SYNC_FILE = path.join(CACHE_DIR, 'last-sync.txt');

// Zotero API rate limits: 100 requests per 2 seconds
const RATE_LIMIT_WINDOW = 2000; // ms
const REQUESTS_PER_WINDOW = 50; // Conservative: half the limit

class RateLimiter {
  constructor() {
    this.requests = [];
    this.delay = 50; // ms between requests
  }

  async waitForSlot() {
    const now = Date.now();
    // Remove old requests
    this.requests = this.requests.filter(t => now - t < RATE_LIMIT_WINDOW);
    
    if (this.requests.length >= REQUESTS_PER_WINDOW) {
      const oldestRequest = this.requests[0];
      const waitTime = RATE_LIMIT_WINDOW - (now - oldestRequest);
      if (waitTime > 0) {
        await this.sleep(waitTime);
      }
    }
    
    this.requests.push(Date.now());
    await this.sleep(this.delay);
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

const rateLimiter = new RateLimiter();

export class ZoteroClient {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.userId = config.userId;
    this.libraryId = config.libraryId;
    this.libraryType = config.libraryType || 'user';
    this.baseUrl = config.baseUrl || 'https://api.zotero.org';
  }

  get libraryPath() {
    if (this.libraryType === 'group' && this.libraryId) {
      return `/groups/${this.libraryId}`;
    }
    return `/users/${this.userId}`;
  }

  /**
   * Make API request with timeout and retry logic
   */
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const controller = new AbortController();
    
    // 30-second timeout per request (well under 90s Zotero limit)
    const timeout = setTimeout(() => controller.abort(), 30000);
    
    try {
      await rateLimiter.waitForSlot();
      
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Zotero-API-Version': '3',
          'Zotero-API-Key': this.apiKey,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Zotero API error ${response.status}: ${response.statusText} - ${errorBody}`);
      }

      return response.json();
    } catch (error) {
      clearTimeout(timeout);
      if (error.name === 'AbortError') {
        throw new Error(`Request timeout after 30s: ${endpoint}`);
      }
      throw error;
    }
  }

  /**
   * Fetch items with pagination (25 items per page)
   * Small batches prevent timeout issues
   */
  async *fetchAllPages(options = {}) {
    const batchSize = 25; // Smaller batch size for stability
    let start = options.start || 0;
    let totalResults = null;
    let hasMore = true;
    let retries = 0;
    const maxRetries = 3;

    while (hasMore && retries < maxRetries) {
      const params = new URLSearchParams();
      params.append('limit', batchSize.toString());
      params.append('start', start.toString());
      params.append('sort', options.sort || 'dateModified');
      params.append('direction', options.direction || 'desc');
      
      // For incremental sync
      if (options.since) {
        params.append('since', options.since);
      }

      const queryString = params.toString();
      const endpoint = `${this.libraryPath}/items?${queryString}`;

      try {
        console.log(`  Fetching items ${start} to ${start + batchSize}...`);
        const items = await this.request(endpoint);
        
        if (items.length === 0) {
          hasMore = false;
        } else {
          yield items;
          start += items.length;
          
          // Check if we've reached the end
          if (items.length < batchSize) {
            hasMore = false;
          }
          
          // Reset retries on success
          retries = 0;
        }
      } catch (error) {
        retries++;
        console.warn(`  Request failed (attempt ${retries}/${maxRetries}): ${error.message}`);
        
        if (retries >= maxRetries) {
          console.error(`  Giving up after ${maxRetries} retries`);
          throw error;
        }
        
        // Wait before retry with exponential backoff
        await new Promise(r => setTimeout(r, 1000 * Math.pow(2, retries)));
      }
    }
  }

  /**
   * Get single item with children (attachments, notes)
   */
  async getItemDetail(key) {
    const [item, children] = await Promise.all([
      this.request(`${this.libraryPath}/items/${key}`),
      this.request(`${this.libraryPath}/items/${key}/children`).catch(() => [])
    ]);
    
    return { ...item, children };
  }

  /**
   * Get all tags in the library
   */
  async getTags() {
    return this.request(`${this.libraryPath}/tags`);
  }

  /**
   * Get version info for incremental sync
   */
  async getVersions() {
    const response = await this.request(`${this.libraryPath}/items?limit=1&format=versions`);
    return response;
  }
}

/**
 * Cache management
 */
export class ZoteroCache {
  constructor() {
    this.cacheDir = CACHE_DIR;
  }

  async ensureCacheDir() {
    try {
      await fs.mkdir(this.cacheDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create cache directory:', error);
    }
  }

  async load() {
    await this.ensureCacheDir();
    try {
      const data = await fs.readFile(CACHE_FILE, 'utf-8');
      return JSON.parse(data);
    } catch {
      return { items: [], lastVersion: 0 };
    }
  }

  async save(cache) {
    await this.ensureCacheDir();
    await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2));
  }

  async getLastSync() {
    try {
      const data = await fs.readFile(LAST_SYNC_FILE, 'utf-8');
      return data.trim();
    } catch {
      return null;
    }
  }

  async setLastSync(timestamp) {
    await this.ensureCacheDir();
    await fs.writeFile(LAST_SYNC_FILE, timestamp);
  }
}

export default ZoteroClient;
