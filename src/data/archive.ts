/**
 * The archive — every synced record, browsable by year, month and pillar.
 *
 * This is the WordPress-style counterpart to the home page's small curated rows.
 * Items are not "moved" into the archive; the archive is the whole collection, and
 * featuring an item on the home page is the curation act (see src/data/pins.ts).
 * So an item the admin stops featuring is archived by default, permanently, with
 * no copy of its data kept anywhere.
 *
 * Source is the Zotero mirror the sync already writes, read once at build time —
 * the same file scripts/build-search-index.js reads. It is gitignored and large
 * (~44 MB for 12,505 items), which is why this module is only imported by pages
 * under src/pages/archive/.
 *
 * Precision: publicationDate is free text in Zotero. Of ~11.7k dated items, ~5.4k
 * carry a day, ~2.7k a month, ~3.5k only a year. Month-level pages therefore
 * exist only where the data supports them; a year-only record still appears on its
 * year page and in the "undated within this year" group of its month view.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { fileURLToPath } from 'node:url';
import type { PillarKey } from './articles';
import { PILLARS } from './articles';

/**
 * Resolve the Zotero mirror.
 *
 * Not relative to this file: Astro hoists modules into dist/ during the build, so
 * import.meta.url points inside dist/ and a ../.. path from here lands in the
 * wrong place. The project root is stable, so resolve from it, and say plainly
 * when the sync has not been run rather than throwing an opaque ENOENT.
 */
const CANDIDATES = [
  path.resolve(process.cwd(), 'src/content/items/all-items.json'),
  path.resolve(process.cwd(), 'content/items/all-items.json'),
];

const MIRROR = CANDIDATES.find((p) => existsSync(p));
if (!MIRROR) {
  throw new Error(
    'The archive needs the Zotero mirror, which is not present.\n' +
    '  looked for: ' + CANDIDATES.join(', ') + '\n' +
    '  run `npm run sync:zotero` first — it writes src/content/items/all-items.json.',
  );
}

export interface ArchiveItem {
  key: string;
  title: string;
  authors: string[];
  year: number | null;
  /** 1-12 when the record's date carries a month, else null. */
  month: number | null;
  /**
   * When the item entered the library — Zotero's dateAdded. This is the WordPress
   * "post date" axis: it reflects the curation timeline (2021-2026, 61 months)
   * rather than when the literature was published, so an archive organised by it
   * is browsable in a way the publication axis — which spans 1843-2027 across
   * ~1,050 year-months — is not.
   */
  addedYear: number | null;
  addedMonth: number | null;
  /** True when an editor set this date by hand rather than Zotero. */
  postDateOverridden?: boolean;
  pillar: PillarKey | null;
  journal: string;
  doi: string;
  url: string;
  /** Publication date exactly as Zotero holds it, for the record's own line. */
  published: string;
}

/** Lean projection — the mirror carries abstracts the archive list does not show. */
function toArchiveItem(raw: Record<string, unknown>): ArchiveItem | null {
  const key = String(raw.zoteroKey || '');
  if (!key) return null;
  const md = (raw.metadata || {}) as Record<string, unknown>;
  const published = String(md.publicationDate || '');
  const year = typeof md.year === 'number' ? md.year : null;

  // Month from the date itself. "2026-04", "2026-04-15" both give April; a bare
  // year gives none. Anything unparseable is treated as no month rather than
  // guessed, because a wrong month is worse than a missing one.
  let month: number | null = null;
  const m = /^\s*(\d{4})-(\d{1,2})/.exec(published);
  if (m) {
    const n = Number(m[2]);
    if (n >= 1 && n <= 12) month = n;
  }

  const pillar = PILLARS[raw.pillar as PillarKey] ? (raw.pillar as PillarKey) : null;

  // dateAdded is ISO ("2022-09-06T04:43:01Z"); fall back to a bare date.
  const added = String(raw.createdAt || raw.updatedAt || '');
  const am = /^(\d{4})-(\d{2})/.exec(added);

  return {
    key,
    title: String(raw.title || 'Untitled record'),
    authors: Array.isArray(md.authors) ? (md.authors as string[]) : [],
    year,
    month,
    addedYear: am ? Number(am[1]) : null,
    addedMonth: am ? Number(am[2]) : null,
    pillar,
    journal: String(md.publication || ''),
    doi: String(md.doi || ''),
    url: String(md.url || ''),
    published,
  };
}

type RawItem = Record<string, unknown>;
const raw = JSON.parse(readFileSync(MIRROR, 'utf8')) as RawItem[];

/** Deduplicate by Zotero key — the mirror holds 12,505 rows for 11,399 records. */
const seen = new Set<string>();
export const ARCHIVE_ITEMS: ArchiveItem[] = [];
for (const item of raw) {
  const lean = toArchiveItem(item);
  if (!lean || seen.has(lean.key)) continue;
  seen.add(lean.key);
  ARCHIVE_ITEMS.push(lean);
}

export const ARCHIVE_COUNT = ARCHIVE_ITEMS.length;

/** Newest first, then by title so a page's order is stable between builds. */
export function byNewest(items: ArchiveItem[]): ArchiveItem[] {
  return [...items].sort((a, b) => (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));
}

export const BY_YEAR = new Map<number, ArchiveItem[]>();
for (const item of ARCHIVE_ITEMS) {
  if (item.year == null) continue;
  const list = BY_YEAR.get(item.year);
  if (list) list.push(item);
  else BY_YEAR.set(item.year, [item]);
}

/** Years that actually have records, newest first. */
export const ARCHIVE_YEARS = [...BY_YEAR.keys()].sort((a, b) => b - a);

/** Months present in a given year, as 1-12, ascending. */
export function monthsIn(year: number): number[] {
  const set = new Set<number>();
  for (const item of BY_YEAR.get(year) || []) if (item.month != null) set.add(item.month);
  return [...set].sort((a, b) => a - b);
}

/**
 * Year-month pages are generated for these years only. Monthly granularity is
 * meaningless for 1947, and generating all ~1,050 buckets would multiply the
 * build's page count for no reader benefit.
 */
export const MONTHLY_YEARS = ARCHIVE_YEARS.filter((y) => (BY_YEAR.get(y) || []).length >= 20);

export const BY_PILLAR = new Map<PillarKey, ArchiveItem[]>();
for (const item of ARCHIVE_ITEMS) {
  if (!item.pillar) continue;
  const list = BY_PILLAR.get(item.pillar);
  if (list) list.push(item);
  else BY_PILLAR.set(item.pillar, [item]);
}

export const PILLAR_COUNTS: Record<string, number> = {};
for (const key of Object.keys(PILLARS) as PillarKey[]) {
  PILLAR_COUNTS[key] = (BY_PILLAR.get(key) || []).length;
}

/** A decade, for the landing page's year list — 2020s, 2010s, … */
export const DECADES = (() => {
  const groups = new Map<number, number[]>();
  for (const year of ARCHIVE_YEARS) {
    const decade = Math.floor(year / 10) * 10;
    const list = groups.get(decade);
    if (list) list.push(year);
    else groups.set(decade, [year]);
  }
  return [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([decade, years]) => ({ decade, years: years.sort((a, b) => b - a) }));
})();

export const PAGE_SIZE = 20;

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return {
    items: items.slice(start, start + size),
    pages,
    current,
    hasPrev: current > 1,
    hasNext: current < pages,
    total: items.length,
  };
}

/** WordPress-style link for a page within an archive section. */
export function pageHref(base: string, page: number): string {
  return page <= 1 ? base : `${base}page/${page}/`;
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
// ── The post-date axis (Zotero dateAdded, admin-overridable) ──────────────
//
// Separate from the publication axis above on purpose: the two answer different
// questions. "What was published in 2026" is research; "what entered the library
// in March 2026" is curation, and is the WordPress-style archive.

/** Admin-set overrides, applied at build time. Pulled from D1 by scripts/sync-dates.mjs. */
const OVERRIDES_FILE = path.resolve(process.cwd(), 'src/data/archive-dates.json');
let OVERRIDES: Record<string, string> = {};
try {
  if (existsSync(OVERRIDES_FILE)) OVERRIDES = JSON.parse(readFileSync(OVERRIDES_FILE, 'utf8'));
} catch { /* no overrides yet — Zotero's dates stand */ }

/** The post date an item is archived under: the override if one exists. */
function postDateOf(item: ArchiveItem): { year: number | null; month: number | null; overridden: boolean } {
  const override = OVERRIDES[item.key];
  if (override) {
    const m = /^(\d{4})-(\d{2})/.exec(override);
    if (m) return { year: Number(m[1]), month: Number(m[2]), overridden: true };
  }
  return { year: item.addedYear, month: item.addedMonth, overridden: false };
}

export interface PostedItem extends ArchiveItem {
  postYear: number | null;
  postMonth: number | null;
  postDateOverridden: boolean;
}

export const POSTED_ITEMS: PostedItem[] = ARCHIVE_ITEMS.map((item) => {
  const d = postDateOf(item);
  return { ...item, postYear: d.year, postMonth: d.month, postDateOverridden: d.overridden };
});

export const BY_POST_YEAR = new Map<number, PostedItem[]>();
for (const item of POSTED_ITEMS) {
  if (item.postYear == null) continue;
  const list = BY_POST_YEAR.get(item.postYear);
  if (list) list.push(item);
  else BY_POST_YEAR.set(item.postYear, [item]);
}

/** Every year with items added, newest first — 2026 back to 2021 today. */
export const POST_YEARS = [...BY_POST_YEAR.keys()].sort((a, b) => b - a);

/** Months present in a post year, as 1-12, ascending. */
export function monthsInPostYear(year: number): number[] {
  const set = new Set<number>();
  for (const item of BY_POST_YEAR.get(year) || []) if (item.postMonth != null) set.add(item.postMonth);
  return [...set].sort((a, b) => a - b);
}

export const POSTED_COUNT = POSTED_ITEMS.filter((i) => i.postYear != null).length;
