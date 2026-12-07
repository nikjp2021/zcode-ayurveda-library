/**
 * Build the glossary module from the curator's Master Synonym Glossary.
 *
 *   node scripts/build-glossary.mjs
 *
 * The source is the Google-Sheets export the curator sent (02-GOAL_Master_Synonym_
 * Glossary.zip), whose own subtitle says what it is for: "For RAG Query Expansion &
 * Metadata Tagging". 58 Active entries, each a primary term and its linked texts,
 * synonyms and spellings — including the diacritic ones, which is the whole point:
 * "Suśruta Saṃhitā", "Mātaṅga Līlā" and "Gaja" are how the texts are actually
 * spelled, and a query typed as "Susruta" or "elephant" is not.
 *
 * The output is a small JSON module bundled with the Functions, not a fetch: 58
 * entries is a few kilobytes, and an extra round trip to R2 on every question would
 * cost more than the data does.
 *
 * Run this again whenever the curator sends a new export — the JSON is generated,
 * so it must never be edited by hand.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = process.argv[2] || 'C:/Users/nikT2/AppData/Local/Temp/glossary/Master Glossary.html';
const OUT = path.join(ROOT, 'functions/_shared/glossary.json');

const s = readFileSync(SRC, 'utf8');

const strip = (t) => t
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&/g, '&')
  .replace(/'/g, "'")
  .replace(/"/g, '"')
  .replace(/\s+/g, ' ')
  .trim();

const entries = s
  .split('<tr')
  .map((r) => [...r.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => strip(m[1])))
  .filter((c) => c.some((x) => x.indexOf('GOAL-') === 0))
  .map((c) => c.slice(1)) // the first cell is the sheet's row number, in a <th>
  .filter((c) => c.length >= 6)
  .map((c) => ({
    id: c[0],
    category: c[1],
    term: c[2],
    aliases: c[3]
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean),
    status: c[5] || 'Active',
  }))
  // Inactive entries are kept in the file but excluded from expansion: the curator
  // marks status by hand, and a withdrawn synonym must stop working.
  .filter((e) => /^active$/i.test(e.status));

if (!entries.length) {
  console.error('No Active entries parsed — is the source a Master Glossary export?');
  process.exit(1);
}

const byId = {};
for (const e of entries) if (byId[e.id]) throw new Error('duplicate id: ' + e.id);
const payload = {
  generated: new Date().toISOString().slice(0, 10),
  source: path.basename(SRC),
  count: entries.length,
  categories: [...new Set(entries.map((e) => e.category))],
  entries,
};

writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n');
console.log('wrote', OUT);
console.log('  entries:', entries.length, '| categories:', payload.categories.join(', '));
const aliasTotal = entries.reduce((n, e) => n + e.aliases.length, 0);
console.log('  aliases:', aliasTotal);