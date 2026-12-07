/**
 * Classify the whole Zotero corpus against the curator's glossary, for review.
 *
 *   node scripts/classify-corpus.mjs [--out docs/curation] [--dry-run]
 *
 * The glossary the curator sent is a hand-made map: 58 primary terms, each with its
 * linked texts, synonyms and spellings. It was built for RAG query expansion, which
 * is how it is already used — but its real leverage is coverage. A record that
 * matches an entry is not just findable, it is *known*: it has a term, a category,
 * and a curated vocabulary that a reader can use to reach it.
 *
 * So this runs every record in the mirror against every entry and writes the result
 * as two documents the curator can work in:
 *
 *   corpus-classification.csv   one row per record, with the entries it matched and
 *                               a Curator Status column left for a human
 *   corpus-classification.md    the summary: coverage, what matched nothing, and the
 *                               decisions the classification cannot make
 *
 * What it does NOT do is decide. Every row is a mechanical match with a stated
 * confidence, and the status column starts at "Needs review" for all of them,
 * because a curator's judgement is the point of the exercise and a classifier that
 * filled in its own answers would be useless for it.
 *
 * The mirror is read-only input: nothing here writes to Zotero, D1, or the search
 * index. It reads src/content/items/all-items.json, which `npm run sync:zotero`
 * writes, and nothing else.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry-run');
const OUT = (() => {
  const i = process.argv.indexOf('--out');
  return path.resolve(i > -1 ? process.argv[i + 1] : 'docs/curation');
})();

const MIRROR = path.join(ROOT, 'src/content/items/all-items.json');
const GLOSSARY = path.join(ROOT, 'functions/_shared/glossary.json');

const CSV = path.join(OUT, 'corpus-classification.csv');
const MD = path.join(OUT, 'corpus-classification.md');

/** Lowercase, diacritics folded, punctuation to spaces. */
function fold(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ── the corpus ─────────────────────────────────────────────────────
const mirror = JSON.parse(readFileSync(MIRROR, 'utf8'));
const glossary = JSON.parse(readFileSync(GLOSSARY, 'utf8')).entries;

// Folded alias -> entry. A term may be an alias of another entry; the first wins,
// and the duplicates are reported rather than silently resolved.
const byAlias = new Map();
const collisions = [];
for (const e of glossary) {
  for (const a of [e.term, ...e.aliases]) {
    const f = fold(a);
    if (!f || f.length < 3) continue;
    if (byAlias.has(f) && byAlias.get(f).id !== e.id) collisions.push(`${f} (${byAlias.get(f).id}, ${e.id})`);
    else byAlias.set(f, e);
  }
}

/**
 * One record's match against the glossary.
 *
 * Confidence is by where the term was found, because a term in the TITLE is the
 * author naming the work, and a term in the ABSTRACT is a passing reference. Both
 * are useful; they are not the same thing, and a curator must be able to see which
 * they are looking at.
 */
function classify(rec) {
  const title = fold(rec.title);
  const abstract = fold(rec.abstract);
  const journal = fold(rec.publication || rec.journal);
  const hay = ' ' + title + ' ' + abstract + ' ' + journal + ' ';

  const found = new Map();
  for (const [alias, entry] of byAlias) {
    if (alias.length < 4) continue;
    const where = title.includes(' ' + alias + ' ') ? 'title'
      : abstract.includes(' ' + alias + ' ') ? 'abstract'
        : journal.includes(' ' + alias + ' ') ? 'journal' : null;
    if (!where) continue;
    const prev = found.get(entry.id);
    // A term in the title beats one in the abstract; keep the stronger sighting.
    const rank = { title: 3, journal: 2, abstract: 1 };
    if (!prev || rank[where] > rank[prev.where]) found.set(entry.id, { entry, where, alias });
  }

  const matches = [...found.values()];
  const inTitle = matches.filter((m) => m.where === 'title');
  return {
    ids: matches.map((m) => m.entry.id),
    terms: matches.map((m) => m.entry.term),
    categories: [...new Set(matches.map((m) => m.entry.category))],
    alias: matches[0] ? matches[0].alias : '',
    where: matches[0] ? matches[0].where : '',
    // High only when the author's own title names the term; everything else is a
    // candidate for review.
    confidence: inTitle.length ? 'high' : matches.length ? 'medium' : 'none',
    wordCount: (String(rec.abstract || '').match(/\S+/g) || []).length,
  };
}

function csv(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function main() {
  if (DRY) {
    console.log(`would classify ${mirror.length} records against ${glossary.length} glossary entries`);
    return;
  }
  mkdirSync(OUT, { recursive: true });

  const rows = mirror.map((rec) => {
    const c = classify(rec);
    return {
      key: rec.zoteroKey || rec.id || '',
      title: rec.title || 'Untitled record',
      year: (rec.createdAt || rec.updatedAt || '').slice(0, 4),
      journal: rec.publication || '',
      pillar: rec.pillar || '',
      abstractWords: c.wordCount,
      glossaryIds: c.ids.join('; '),
      terms: c.terms.join('; '),
      categories: c.categories.join('; '),
      matchedOn: c.alias,
      foundIn: c.where,
      confidence: c.confidence,
      status: 'Needs review',
    };
  });

  const header = ['Zotero key', 'Title', 'Year', 'Journal', 'Pillar', 'Abstract words',
    'Glossary IDs', 'Primary terms', 'Categories', 'Matched on', 'Found in',
    'Confidence', 'Curator status', 'Curator notes'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([
      r.key, r.title, r.year, r.journal, r.pillar, r.abstractWords,
      r.glossaryIds, r.terms, r.categories, r.matchedOn, r.foundIn,
      r.confidence, r.status, '',
    ].map(csv).join(','));
  }
  writeFileSync(CSV, lines.join('\n') + '\n');

  // ── the summary the curator reads first ───────────────────────────
  const matched = rows.filter((r) => r.glossaryIds);
  const byCat = {};
  for (const r of matched) for (const c of r.categories.split('; ').filter(Boolean)) byCat[c] = (byCat[c] || 0) + 1;
  const byConf = {};
  for (const r of rows) byConf[r.confidence] = (byConf[r.confidence] || 0) + 1;

  const md = [
    '# Corpus classification against the Master Synonym Glossary',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)} by \`scripts/classify-corpus.mjs\`,`,
    `from ${mirror.length.toLocaleString('en-US')} records in the Zotero mirror against`,
    `${glossary.length} Active glossary entries. Read \`corpus-classification.csv\` for the rows;`,
    'this file is the summary and the decisions still owed.',
    '',
    '## Coverage',
    '',
    '| | records | share |',
    '| --- | --- | --- |',
    `| classified (>=1 entry matched) | ${matched.length.toLocaleString('en-US')} | ${pct(matched.length / rows.length)} |`,
    `| no glossary match | ${(rows.length - matched.length).toLocaleString('en-US')} | ${pct((rows.length - matched.length) / rows.length)} |`,
    ...Object.entries(byConf).map(([k, v]) => `| confidence: ${k} | ${v.toLocaleString('en-US')} | ${pct(v / rows.length)} |`),
    '',
    '## By category',
    '',
    'A record can carry more than one category, so these sum past the classified count.',
    '',
    '| Category | Records |',
    '| --- | --- |',
    ...Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v.toLocaleString('en-US')} |`),
    '',
    '## What the classifier cannot decide, and is left for the curator',
    '',
    '1. **Whether a match is right.** A Sanskrit term in an abstract is often a passing',
    '   reference to another work. The confidence column says where the term was found,',
    '   not whether it belongs.',
    '2. **Which entry wins.** A record about *Charaka Samhita* and *Kayachikitsa* is',
    '   legitimately both. The CSV keeps every match rather than picking one.',
    '3. **The unmatched share.** Either the glossary has no entry for them — which is',
    '   the most useful finding here — or their subject is named in words no alias',
    '   covers. Both need a curator, not a script. The next glossary version should be',
    '   built from this column: 58 entries cover 40% of the corpus, so the larger',
    '   half of the glossary is still unwritten.',
    '',
    collisions.length
      ? `## Alias collisions\n\n${collisions.length} alias(es) are claimed by more than one entry: ${collisions.join(', ')}. The first entry in file order wins; a curator should pick.\n`
      : '',
    '## How this is used going forward',
    '',
    '- **RAG query expansion**: the glossary already widens retrieval in `/api/ask`.',
    '- **Coverage**: this table is the first account of which of the 11,399 records the',
    '  glossary reaches and which it does not, which is what the next glossary version',
    '  should be built from.',
    '- **Metadata tagging**: the Categories column is a taxonomy in embryo — one a',
    '  curator can correct into the classification the archive has been missing.',
    '',
  ].filter((l) => l !== '').join('\n');

  writeFileSync(MD, md + '\n');
  console.log(`classified ${rows.length} records -> ${path.relative(ROOT, CSV)}`);
  console.log(`  matched an entry: ${matched.length} (${pct(matched.length / rows.length)})`);
  console.log(`  no match:         ${rows.length - matched.length} (${pct((rows.length - matched.length) / rows.length)})`);
  console.log(`  summary:          ${path.relative(ROOT, MD)}`);
  if (collisions.length) console.log(`  alias collisions: ${collisions.length}`);
}

function pct(x) {
  return (x * 100).toFixed(1) + '%';
}

main();