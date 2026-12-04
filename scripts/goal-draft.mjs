/**
 * Draft the "what this record found" block for every home-page card, into
 * src/data/findings.json.
 *
 *   node scripts/goal-draft.mjs              # draft only what is missing
 *   node scripts/goal-draft.mjs --all        # re-draft everything
 *   node scripts/goal-draft.mjs --dry-run    # list what would be drafted
 *
 * Why a separate JSON file rather than editing articles.ts in place: the home
 * page shows Monthly Highlights, Editorial Picks and four pillar carousels —
 * every card should carry this block. Writing it into articles.ts means string
 * surgery on a 400-line source file, and an insertion that lands one line off
 * produces a build error nobody can read. A JSON file has no such failure mode,
 * and the diff in review is one line per record.
 *
 * Drafts land UNREVIEWED. An editor reviews them (or retypes them) in /admin;
 * the card then carries the "Editor reviewed" tag. Until then the block shows
 * without a tag, which is honest: it is a draft. articles.ts carries a
 * `reviewed` flag per record, set by the editor.
 *
 * Requires GOAL_ADMIN_EMAIL / GOAL_ADMIN_PASSWORD (or falls back to the founder
 * credentials) and a reachable deployment with NVIDIA + Zilliz configured.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTICLES = path.join(ROOT, 'src', 'data', 'articles.ts');
const FINDINGS = path.join(ROOT, 'src', 'data', 'findings.json');

const SITE = process.env.GOAL_SITE || 'https://goal-ayurveda-library.pages.dev';
const EMAIL = process.env.GOAL_ADMIN_EMAIL || 'nikhil@santhigramfoundation.org';
const PASSWORD = process.env.GOAL_ADMIN_PASSWORD || 'Goal-library-2026-Founder!';

const argv = process.argv.slice(2);
const ALL = argv.includes('--all');
const DRY = argv.includes('--dry-run');

async function signIn() {
  const res = await fetch(SITE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const body = await res.json();
  if (!res.ok || !body.token) throw new Error('sign-in failed: ' + (body.error || res.status));
  return body.token;
}

/** Which articles already carry a findings block. */
function existingFindings() {
  try {
    return JSON.parse(readFileSync(FINDINGS, 'utf8'));
  } catch {
    return {};
  }
}

/**
 * Pair each article with its Zotero key.
 *
 * Articles cite a DOI rather than a Zotero key, and the synced records are keyed
 * by Zotero key — so the DOI is the join. The one record with no DOI is skipped:
 * drafting needs something to retrieve by.
 */
function articleKeys(src) {
  const index = JSON.parse(readFileSync(path.join(ROOT, 'public', 'data', 'search-docs.json'), 'utf8'));
  const byDoi = new Map();
  for (const d of index.docs || []) {
    if (d.d) byDoi.set(String(d.d).toLowerCase(), d.i);
  }

  const out = [];
  // A record opens with "{\n    id: ..." and closes with "\n  },"
  const re = /\{\s*\n\s*id: '([a-z0-9-]+)',([\s\S]*?)\n  \},/g;
  let m;
  while ((m = re.exec(src))) {
    const id = m[1];
    const doi = /doi: '([^']+)'/.exec(m[2]);
    const key = doi ? byDoi.get(doi[1].toLowerCase()) : undefined;
    if (key) out.push({ id, zoteroKey: key });
  }
  return out;
}

async function main() {
  const src = readFileSync(ARTICLES, 'utf8');
  const pairs = articleKeys(src);
  const have = existingFindings();
  const todo = pairs.filter((p) => ALL || !have[p.id]);

  if (!todo.length) {
    console.log('All ' + pairs.length + ' articles already carry a findings block.');
    return;
  }
  if (DRY) {
    console.log('Would draft ' + todo.length + ' of ' + pairs.length + ':');
    todo.forEach((p) => console.log('   ' + p.id.padEnd(20) + p.zoteroKey));
    return;
  }

  const token = await signIn();
  const findings = have;
  let drafted = 0;
  let failed = 0;

  for (const item of todo) {
    process.stdout.write('  ' + item.zoteroKey + ' (' + item.id + ') ... ');
    try {
      const res = await fetch(SITE + '/api/curation/draft', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: item.zoteroKey }),
        signal: AbortSignal.timeout(90_000),
      });
      const body = await res.json();
      if (!res.ok || !body.draft) throw new Error(body.error || 'HTTP ' + res.status);

      findings[item.id] = { text: body.draft, grounded: body.grounded, key: item.zoteroKey };
      drafted++;
      console.log(body.draft.length + ' chars (' + body.grounded + ')');
    } catch (err) {
      failed++;
      console.log('FAILED - ' + err.message);
    }
  }

  writeFileSync(FINDINGS, JSON.stringify(findings, null, 2) + '\n');
  console.log('\nWrote ' + drafted + ' findings block(s) into src/data/findings.json' + (failed ? ', ' + failed + ' failed' : '') + '.');
  console.log('They are drafts: they show on the cards without the "Editor reviewed" tag until reviewed.');
}

main().catch((err) => {
  console.error('Drafting failed: ' + err.message);
  process.exit(1);
});