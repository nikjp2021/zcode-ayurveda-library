/**
 * Copy the curated imagery from public/img into R2.
 *
 *   node scripts/migrate-images-to-r2.mjs            # copy everything under public/img
 *   node scripts/migrate-images-to-r2.mjs --dry-run  # report what would move, change nothing
 *
 * WHY A SCRIPT AND NOT A DASHBOARD DRAG. The carousel and card images are
 * referenced by path in the source, and the references have to be repointed to
 * match. Copying by hand and repointing by hand is how a reference ends up
 * aimed at an object nobody uploaded — and that failure looks like a broken
 * image on the home page, not like a failed upload.
 *
 * It copies. It does not delete: the local files stay until the site has been
 * seen serving from R2, because a missed reference is exactly the case where the
 * old file is the only thing holding the page together.
 *
 * Credentials are parsed the same way scripts/upload-index.mjs parses them —
 * the labels and values span lines in the credentials file, and a regex written
 * for a KEY=value shape silently finds nothing. Signing is SigV4 with Node's own
 * crypto, so this adds no dependency.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash, createHmac } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRY = process.argv.includes('--dry-run');
const SRC = path.join(ROOT, 'public', 'img');
const BUCKET = 'goal-assets';

const TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
};

/** Every file under public/img, as an R2 key that preserves its relative path. */
function inventory(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) inventory(full, base, out);
    else if (TYPES[path.extname(entry.name).toLowerCase()]) out.push(full);
  }
  return out;
}

const files = existsSync(SRC) ? inventory(SRC) : [];
const total = files.reduce((n, f) => n + statSync(f).size, 0);
console.log(`${DRY ? '[dry run] ' : ''}${files.length} objects under public/img, ${(total / 1024 / 1024).toFixed(2)} MB`);

if (DRY) {
  for (const f of files) console.log(`  would copy ${path.relative(SRC, f).replace(/\\/g, '/')}`);
  process.exit(0);
}
if (files.length === 0) {
  console.log('nothing to migrate');
  process.exit(0);
}

// ── credentials, parsed exactly as upload-index.mjs parses them ──────────────
const credFile = (() => {
  const inEnv = path.resolve(ROOT, '../../ENV/Cloudflare.env');
  const atRoot = path.resolve(ROOT, '../../Cloudflare.env');
  return existsSync(inEnv) ? inEnv : atRoot;
})();
const raw = readFileSync(credFile, 'utf8');

const pick = (re, envVar) => {
  const m = raw.match(re);
  return m?.[1] ?? process.env[envVar];
};

const accessKeyId = pick(/Access Key ID\s+([A-Za-z0-9]+)/, 'R2_ACCESS_KEY_ID');
const secretAccessKey = pick(/Secret Access Key\s+([A-Za-z0-9/+]+)/, 'R2_SECRET_ACCESS_KEY');
const account = pick(/accounts\/([0-9a-f]+)/, 'CLOUDFLARE_ACCOUNT_ID');

if (!accessKeyId || !secretAccessKey || !account) {
  console.error('R2 credentials not found (Access Key ID / Secret Access Key / account id).');
  process.exit(1);
}

const endpoint = `https://${account}.r2.cloudflarestorage.com`;
const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, msg) => createHmac('sha256', key).update(msg).digest();

/** SigV4 for one PUT. R2 uses region "auto" and service "s3". */
function authFor(key, payload, contentType) {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const host = endpoint.replace(/^https:\/\//, '');
  const payloadHash = sha256Hex(payload);
  const canonicalUri = `/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const canonicalHeaders =
    `host:${host}\n` + `x-amz-content-sha256:${payloadHash}\n` + `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = ['PUT', canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), 'auto'), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  return {
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    'Content-Type': contentType,
    'Cache-Control': 'public, max-age=31536000, immutable',
  };
}

async function put(key, payload, contentType) {
  const res = await fetch(`${endpoint}/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'PUT',
    headers: authFor(key, payload, contentType),
    body: payload,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${detail.slice(0, 200)}`);
  }
}

let ok = 0;
let failed = 0;
for (const file of files) {
  const key = path.relative(SRC, file).replace(/\\/g, '/');
  const type = TYPES[path.extname(file).toLowerCase()];
  try {
    await put(key, readFileSync(file), type);
    ok += 1;
    console.log(`  ok    ${key}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${key} — ${err.message}`);
  }
}

console.log(`\n${ok} copied, ${failed} failed`);
console.log('Served at /api/assets/<key> once the Workers bundle is deployed.');
process.exit(failed > 0 ? 1 : 0);