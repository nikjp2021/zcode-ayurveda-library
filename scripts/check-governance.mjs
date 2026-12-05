/**
 * Verify GOVERNANCE.md's LIVE STATE block against reality.
 *
 * A governance file that says "all green" cannot make a broken deployment green,
 * but it *can* state something flatly false and be believed for months. So the
 * block is parsed and each value compared — a mismatch fails the run, the same way
 * a dead service does. That is the point of the check: the file is accountable,
 * not merely present.
 *
 * Imported by preflight-live.mjs, which owns the report format.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const ACCOUNT = 'a6ccff0a3b9454a9bca8864c20535384';
const D1 = 'aac9af27-8a64-4057-94bb-9c6cedd3a697';

export async function checkGovernance(record, token) {
  const file = path.join(ROOT, 'GOVERNANCE.md');
  if (!existsSync(file)) {
    record('governance: file', 'FAIL', 'GOVERNANCE.md is missing',
      'It is the single source of truth — restore it from git history.');
    return;
  }

  const md = readFileSync(file, 'utf8');
  // \r? because the file is written with CRLF line endings on Windows, and a plain
  // \n anchor silently fails to match.
  const block = /```\r?\n(PAGES_PROJECT[\s\S]*?)```/.exec(md);
  if (!block) {
    record('governance: LIVE STATE', 'FAIL', 'no LIVE STATE block found',
      'Add a fenced block beginning with PAGES_PROJECT.');
    return;
  }

  const stated = {};
  for (const line of block[1].split('\n')) {
    const m = /^(\S+)\s{2,}(.+)$/.exec(line.trim());
    if (m) stated[m[1]] = m[2].trim();
  }

  const live = {};
  if (token) {
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/pages/projects/goal-ayurveda-library`,
        { headers: { Authorization: 'Bearer ' + token } });
      const r = (await res.json()).result || {};
      live.PAGES_PROJECT = r.name;
      live.PRODUCTION_BRANCH = r.production_branch;
      const r2 = ((r.deployment_configs || {}).production || {}).r2_buckets || {};
      const bucket = Object.values(r2)[0];
      if (bucket) live.R2_BUCKET = bucket.name;
    } catch { /* the Pages check in preflight-live already reports this */ }

    const q = async (sql) => {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/d1/database/${D1}/query`,
        { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ sql }) });
      return String((await res.json()).result[0].results[0].n);
    };
    try {
      live.D1_PINS = await q('SELECT COUNT(*) AS n FROM pins');
      live.D1_POST_DATES = await q('SELECT COUNT(*) AS n FROM post_dates');
      live.D1_ZOTERO_ITEMS = await q('SELECT COUNT(*) AS n FROM zotero_items');
    } catch { /* the D1 check in preflight-live already reports this */ }
  }

  try {
    const arts = readFileSync(path.join(ROOT, 'src/data/articles.ts'), 'utf8');
    live.CURATED_ARTICLES = String((arts.match(/\n    zoteroKey: '/g) || []).length);
  } catch { /* optional */ }

  const drift = [];
  for (const [key, liveValue] of Object.entries(live)) {
    if (liveValue === undefined || liveValue === null) continue;
    const statedValue = stated[key];
    if (statedValue === undefined) continue;   // not in the block: nothing to drift
    if (statedValue !== liveValue) drift.push(`${key}: file says "${statedValue}", live is "${liveValue}"`);
  }

  const checked = Object.keys(live).filter((k) => live[k] != null).length;
  if (drift.length) {
    record('governance: LIVE STATE', 'FAIL', `${drift.length} of ${checked} values drifted`,
      'GOVERNANCE.md is wrong and will mislead the next session:\n    ' + drift.join('\n    '));
  } else {
    record('governance: LIVE STATE', 'PASS', `${checked} values match the file`);
  }
}