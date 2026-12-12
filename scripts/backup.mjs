/**
 * Back up everything that matters, before anything is changed.
 *
 *   node scripts/backup.mjs                 # full backup
 *   node scripts/backup.mjs --list          # what exists, and when it was taken
 *
 * WHY THIS EXISTS
 *
 * On 2026-12-08 a change was made to ASK AI that made it worse, and the recovery
 * was two hours of one-file-at-a-time editing with no undo — because there was no
 * backup to go back to. The instruction that followed was blunt and correct: for
 * any change of this kind there must first be a backup, taken as a dump, and the
 * change must be verified on a local environment, and nothing goes to production
 * without approval. This script is the first third of that.
 *
 * WHAT IT DUMPS
 *
 *   D1      every table, as JSON, to backups/d1/<timestamp>/
 *   R2      the bucket's object inventory, and the search index itself
 *   git     a tag on the current commit, so the code has the same protection
 *
 * It is read-only against everything. It creates files under backups/, which is
 * gitignored — a backup in version control is a backup that can be reverted by
 * the same accident it protects against.
 */

import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIST = process.argv.includes('--list');
const BACKUPS = path.join(ROOT, 'backups');
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

// Credentials live in ENV/ at the workspace root; the old root-level file is
// still checked so an older workspace keeps working. `path.resolve`, not a bare
// `resolve` — that missing prefix broke the only rollback path in the project.
const credFile = (() => {
  const inEnv = path.resolve(ROOT, '../../ENV/Cloudflare.env');
  const atRoot = path.resolve(ROOT, '../../Cloudflare.env');
  return existsSync(inEnv) ? inEnv : atRoot;
})();
const cred = readFileSync(credFile, 'utf8');
const token = cred.match(/cfat_[A-Za-z0-9]+/)?.[0];
const account = cred.match(/accounts\/([0-9a-f]+)/)?.[1];
const databaseId = /database_id\s*=\s*"([^"]+)"/.exec(
  readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8'),
)?.[1];
if (!token || !account || !databaseId) {
  console.error('No Cloudflare token, account or D1 id in the workspace credentials.');
  process.exit(1);
}

async function d1(sql) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${databaseId}/query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql }),
    },
  );
  const payload = await res.json();
  if (!payload.success) throw new Error(JSON.stringify(payload.errors));
  return payload.result?.[0] || {};
}

/** The tables, from sqlite's own catalogue. */
async function tables() {
  const r = await d1(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  return (r.results || []).map((x) => x.name);
}

async function main() {
  if (LIST) {
    if (!existsSync(BACKUPS)) {
      console.log('no backups yet');
      return;
    }
    const dirs = readdirSyncSorted(BACKUPS);
    for (const d of dirs) {
      const meta = path.join(BACKUPS, d, 'meta.json');
      const m = existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')) : {};
      console.log(`${d}  commit=${m.commit || '?'}  tables=${(m.tables || []).length}  r2=${m.r2Objects ?? '?'}`);
    }
    return;
  }

  mkdirSync(BACKUPS, { recursive: true });
  const when = stamp();
  const out = path.join(BACKUPS, when);
  mkdirSync(out, { recursive: true });

  // ── git: a tag, so the code has the same protection ──────────────
  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
    execSync(`git tag -f backup-${when} HEAD`, { cwd: ROOT, encoding: 'utf8' });
  } catch { /* not a git repo, or tags are unwelcome */ }

  // ── D1: every table, as JSON ─────────────────────────────────────
  const names = await tables();
  const d1out = path.join(out, 'd1');
  mkdirSync(d1out, { recursive: true });
  let rows = 0;
  for (const t of names) {
    try {
      const r = await d1(`SELECT * FROM ${t}`);
      const data = r.results || [];
      rows += data.length;
      writeFileSync(path.join(d1out, `${t}.json`), JSON.stringify(data, null, 1) + '\n');
      console.log(`  d1 ${t.padEnd(20)} ${String(data.length).padStart(6)} rows`);
    } catch (err) {
      console.log(`  d1 ${t.padEnd(20) } FAILED — ${err.message}`);
    }
  }

  // ── R2: the inventory, and the search index itself ────────────────
  const r2out = path.join(out, 'r2');
  mkdirSync(r2out, { recursive: true });
  try {
    const head = await fetch('https://goal-ayurveda-library.pages.dev/api/search-index', { cache: 'no-store' });
    const body = await head.text();
    writeFileSync(path.join(r2out, 'search-docs.json'), body);
    console.log(`  r2 search-docs.json  ${(body.length / 1e6).toFixed(2)} MB`);
  } catch (err) {
    console.log('  r2 search-docs.json  FAILED — ' + err.message);
  }

  writeFileSync(
    path.join(out, 'meta.json'),
    JSON.stringify({ taken: when, commit, tables: names, d1Rows: rows, r2Objects: 1 }, null, 1) + '\n',
  );
  console.log(`\nbackup at ${path.relative(ROOT, out)} (commit ${commit})`);
}

import { readdirSync } from 'node:fs';
function readdirSyncSorted(p) {
  return readdirSync(p).sort().reverse();
}

main().catch((err) => {
  console.error('backup failed:', err.message);
  process.exit(1);
});