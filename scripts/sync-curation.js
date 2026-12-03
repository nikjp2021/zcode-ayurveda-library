#!/usr/bin/env node
/**
 * Pull curation pins from Postgres into src/data/pins.json at build time.
 *
 * The database is the source of truth for editorial pins; the static build
 * bakes the current state in. If Postgres is not configured (e.g. a local
 * build without credentials), the committed pins.json is used unchanged.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PINS = path.join(ROOT, 'src', 'data', 'pins.json');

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
  } catch { /* no .env */ }
}

async function main() {
  await loadDotEnv();
  const url = process.env.DATABASE_URL;

  if (!url) {
    console.log('DATABASE_URL not set — keeping existing pins.json');
    return;
  }

  let neon;
  try {
    ({ neon } = await import('@neondatabase/serverless'));
  } catch {
    console.log('@neondatabase/serverless not installed — keeping existing pins.json');
    return;
  }

  try {
    const sql = neon(url);
    await sql.query(`CREATE TABLE IF NOT EXISTS curation_pins (
      zotero_key TEXT PRIMARY KEY,
      headline   TEXT,
      impact     TEXT,
      pillar     TEXT,
      note       TEXT,
      added_by   TEXT,
      added_at   TIMESTAMPTZ DEFAULT now()
    );`);

    const rows = await sql.query('SELECT * FROM curation_pins ORDER BY added_at DESC');
    const pins = (rows || []).map((r) => ({
      key: r.zotero_key,
      headline: r.headline || undefined,
      impact: r.impact || undefined,
      pillar: r.pillar || undefined,
      note: r.note || undefined,
      addedBy: r.added_by || undefined,
      addedAt: r.added_at || undefined,
    }));

    const payload = {
      version: 1,
      updatedAt: new Date().toISOString(),
      carousel: pins.slice(0, 12),
      collections: [],
      pins,
    };

    await fs.writeFile(PINS, JSON.stringify(payload, null, 2) + '\n');
    console.log(`Pulled ${pins.length} pin(s) from Postgres into pins.json`);
  } catch (err) {
    console.warn(`WARNING: could not read Postgres (${err.message}) — keeping existing pins.json`);
  }
}

main();