#!/usr/bin/env node
/**
 * Copy the editorial curation file into the public data path so the admin UI
 * and the build both read the same source of truth.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'data', 'pins.json');
const DEST_DIR = path.join(ROOT, 'public', 'data');
const DEST = path.join(DEST_DIR, 'pins.json');

await fs.mkdir(DEST_DIR, { recursive: true });
await fs.copyFile(SRC, DEST);
console.log('Copied pins.json to public/data/');