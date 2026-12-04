/**
 * Pull the Astro post dates from D1 into the repo, so the static build can read
 * them the way it reads pins.
 *
 *   node scripts/sync-dates.mjs
 *
 * The build cannot query D1 directly — D1 is a Workers binding, available at
 * request time but not during `astro build`. So the live editorial layer is pulled
 * down and written as data, exactly as scripts/sync-curation.js does for pins.
 * Run this, then `npm run build`, for a date change to reach the site.
 *
 * Output shape is a map of Zotero key → post date, which is what
 * src/data/archive.ts reads.
 */

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/archive-dates.json');
const SITE = process.env.GOAL_SITE || 'https://goal-ayurveda-library.pages.dev';

async function main() {
  const res = await fetch(`${SITE}/api/curation/dates`, { cache: 'no-store' });
  if (!res.ok) {
    console.error(`Could not read post dates: HTTP ${res.status}`);
    process.exit(1);
  }
  const body = await res.json();
  const dates = (body.dates || []).filter((d) => d.postDate);

  // A map, not a list: archive.ts looks a record up by its Zotero key.
  const map = {};
  for (const d of dates) map[d.key] = d.postDate;

  writeFileSync(OUT, JSON.stringify(map, null, 1));
  const byStatus = {};
  for (const d of (body.dates || [])) byStatus[d.status] = (byStatus[d.status] || 0) + 1;
  console.log(`Wrote ${dates.length} post date(s) to ${path.relative(ROOT, OUT)}`);
  console.log('by status:', JSON.stringify(byStatus));
}

main().catch((err) => { console.error(err.message); process.exit(1); });
