/**
 * Create or reset an administrator account in D1.
 *
 *   node scripts/goal-admin.mjs founder@santhigram.org "Display Name" 'password'
 *
 * Credentials are never written into the repository — the script hashes the
 * password with PBKDF2-SHA256 and sends only the hash plus a fresh salt to the
 * D1 HTTP API. Run it once to bootstrap the library; re-run it to recover a lost
 * password.
 */

import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { pbkdf2Sync, randomBytes } = require('node:crypto');

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readDotEnv() {
  // Node does not load .env by itself.
  for (const file of ['.env.local', '.env']) {
    try {
      const text = readFileSync(resolve(REPO, file), 'utf8');
      for (const line of text.split(/\r?\n/)) {
        const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    } catch {
      /* not present — fine */
    }
  }
}

async function main() {
  const [emailArg, nameArg, passwordArg] = process.argv.slice(2);
  if (!emailArg || !passwordArg) {
    console.error('usage: node scripts/goal-admin.mjs <email> <display-name> <password>');
    process.exit(1);
  }
  if (passwordArg.length < 10) {
    console.error('password must be at least 10 characters');
    process.exit(1);
  }

  readDotEnv();

  const envFile = process.env.CLOUDFLARE_ENV_FILE || resolve(REPO, '../../Cloudflare.env');
  let token;
  let account;
  try {
    const text = readFileSync(envFile, 'utf8');
    token = /cfat_[A-Za-z0-9]+/.exec(text)?.[0];
    account = /accounts\/([0-9a-f]+)/.exec(text)?.[1];
  } catch {
    /* fall through to env vars */
  }
  token = token || process.env.CLOUDFLARE_API_TOKEN;
  account = account || process.env.CLOUDFLARE_ACCOUNT_ID;

  const databaseId =
    process.env.GOAL_D1_DATABASE_ID || /database_id\s*=\s*"([^"]+)"/.exec(readFileSync(resolve(REPO, 'wrangler.toml'), 'utf8'))?.[1];

  if (!token || !account || !databaseId) {
    console.error('Missing CLOUDFLARE_API_TOKEN / account id / D1 database id.');
    process.exit(1);
  }

  const email = emailArg.trim().toLowerCase();
  const displayName = (nameArg || email).trim();
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(passwordArg, salt, 100_000, 32, 'sha256').toString('hex');

  const sql = `INSERT INTO users (email, display_name, role, password_hash, password_salt, created_by)
                    VALUES (?, ?, 'admin', ?, ?, 'bootstrap')
               ON CONFLICT(email) DO UPDATE SET
                    display_name  = excluded.display_name,
                    role          = 'admin',
                    password_hash = excluded.password_hash,
                    password_salt = excluded.password_salt,
                    active        = 1`;

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${databaseId}/query`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql, params: [email, displayName, hash, salt] }),
    },
  );

  const payload = await res.json();
  if (!payload.success) {
    console.error('Cloudflare rejected the request:', JSON.stringify(payload.errors));
    process.exit(1);
  }

  console.log(`Administrator ready: ${email} (${displayName})`);
  console.log('They can now sign in at /admin with that password.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});