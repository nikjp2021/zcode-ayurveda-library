/**
 * Upload the keyword search index to R2, and trim what the site otherwise ships.
 *
 *   node scripts/upload-index.mjs                # content-versioned key + stable key
 *   node scripts/upload-index.mjs --key <key>    # an exact object key
 *
 * public/data/search-index.json is ~10 MB once the whole library is synced, so it
 * must not ride along with the page. The build splits it into:
 *
 *   search-meta.json   meta + facets (~6 KB) — rendered into the page inline
 *   search-docs.json   document records (~6.5 MB) — uploaded here, served from
 *                      /api/search-index so no visitor downloads it with the page
 *
 * The big index is deleted from dist afterwards; leaving it there would still put
 * megabytes on the deploy.
 *
 * The upload goes straight to the R2 S3 API rather than through wrangler, because
 * spawning wrangler's Windows .CMD shim from Node fails with EINVAL — with stdin
 * or a --file argument alike. Signing is the standard SigV4, and the credentials
 * are already in Cloudflare.env.
 */

import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUCKET = 'goal-assets';

function pick(pattern, envVar) {
  for (const file of [path.resolve(ROOT, '../../Cloudflare.env'), path.resolve(ROOT, '../Cloudflare.env')]) {
    try {
      const m = pattern.exec(readFileSync(file, 'utf8'));
      if (m) return m[1];
    } catch {
      /* try the next */
    }
  }
  return process.env[envVar];
}

function credentials() {
  const accessKeyId = pick(/Access Key ID\s+([A-Za-z0-9]+)/, 'R2_ACCESS_KEY_ID');
  const secretAccessKey = pick(/Secret Access Key\s+([A-Za-z0-9]+)/, 'R2_SECRET_ACCESS_KEY');
  const account = pick(/accounts\/([0-9a-f]+)/, 'CLOUDFLARE_ACCOUNT_ID');

  if (!accessKeyId || !secretAccessKey || !account) {
    console.error('R2 credentials not found in Cloudflare.env (Access Key ID / Secret Access Key).');
    process.exit(1);
  }
  return {
    accessKeyId,
    secretAccessKey,
    endpoint: `https://${account}.r2.cloudflarestorage.com`,
  };
}

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, msg) => createHmac('sha256', key).update(msg).digest();

/** SigV4 signature for one PUT. R2 uses region "auto" and service "s3". */
function signPut({ accessKeyId, secretAccessKey, endpoint, key, payload }) {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const host = endpoint.replace(/^https:\/\//, '');
  const payloadHash = sha256Hex(payload);
  const canonicalUri = `/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = ['PUT', canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');

  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), 'auto'), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  return {
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    'Content-Type': 'application/json',
    'Content-Length': String(payload.length),
  };
}

async function putObject(creds, key, payload) {
  const headers = signPut({ ...creds, key, payload });
  const res = await fetch(`${creds.endpoint}/${BUCKET}/${key}`, {
    method: 'PUT',
    headers,
    body: payload,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`PUT ${key} → HTTP ${res.status} ${detail.slice(0, 300)}`);
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const keyIdx = argv.indexOf('--key');

  const docsFile = path.join(ROOT, 'public', 'data', 'search-docs.json');
  if (!existsSync(docsFile)) {
    console.error(`${docsFile} is missing — run \`npm run build:search\` first.`);
    process.exit(1);
  }

  const creds = credentials();
  const docs = JSON.parse(readFileSync(docsFile, 'utf8')).docs || [];
  const payload = Buffer.from(JSON.stringify({ docs }), 'utf8');
  const hash = sha256Hex(payload).slice(0, 12);
  const key = (keyIdx !== -1 && argv[keyIdx + 1]) || `search/docs-${hash}.json`;

  console.log(
    `uploading ${BUCKET}/${key} — ${docs.length} docs, ` +
      `${(payload.length / 1024 / 1024).toFixed(2)} MB, sha256 ${hash}`,
  );

  await putObject(creds, key, payload);
  console.log('uploaded');

  // The API serves one fixed key, so publish this version under it too.
  const stableKey = 'search/docs.json';
  if (key !== stableKey) {
    await putObject(creds, stableKey, payload);
    console.log(`also published as ${stableKey}`);
  }

  // Keep the deploy lean: the big index is served from R2 by /api/search-index,
  // so shipping it with the page put 6.6 MB on every deploy for no reader.
  //
  // Trim it in BOTH places. dist/data is what gets uploaded, and public/data is
  // what the next `astro build` copies back into dist/data — trimming only the
  // dist copy let the file reappear on the following build, which is exactly what
  // the preflight caught.
  const trims = [
    path.join(ROOT, 'dist', 'data', 'search-index.json'),
    path.join(ROOT, 'dist', 'data', 'search-docs.json'),
    path.join(ROOT, 'public', 'data', 'search-docs.json'),
  ];
  for (const full of trims) {
    if (!existsSync(full)) continue;
    const mb = (statSync(full).size / 1024 / 1024).toFixed(2);
    unlinkSync(full);
    console.log(`removed ${full.replace(ROOT, '')} from the deploy (${mb} MB)`);
  }
}

main().catch((err) => {
  console.error(`Upload failed: ${err.message}`);
  process.exit(1);
});