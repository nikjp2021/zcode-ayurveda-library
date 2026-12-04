/** Confirm the object key the API reads actually exists in R2.
 *  Signs with the same SigV4 shape as scripts/upload-index.mjs, which is verified. */
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const text = readFileSync(path.resolve(ROOT, '../../Cloudflare.env'), 'utf8');
const ak = /Access Key ID\s+([A-Za-z0-9]+)/.exec(text)[1];
const sk = /Secret Access Key\s+([A-Za-z0-9]+)/.exec(text)[1];
const account = /accounts\/([0-9a-f]+)/.exec(text)[1];
const endpoint = `https://${account}.r2.cloudflarestorage.com`;
const host = endpoint.replace(/^https:\/\//, '');
const BUCKET = 'goal-assets';

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, msg) => createHmac('sha256', key).update(msg).digest();

function sign(method, key) {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const payloadHash = sha256Hex('');
  const canonicalUri = `/${BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`;
  // Same ordering as the PUT that upload-index.mjs uses successfully.
  const canonicalHeaders =
    `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${sk}`, dateStamp), 'auto'), 's3'), 'aws4_request');
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  return {
    Authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
}

for (const key of ['search/docs.json']) {
  const res = await fetch(`${endpoint}/${BUCKET}/${key}`, { method: 'HEAD', headers: sign('HEAD', key) });
  const len = res.headers.get('content-length');
  console.log(`HEAD ${key} → ${res.status}${len ? `  ${len} bytes` : ''}`);
  if (res.status === 404) {
    const list = await fetch(`${endpoint}/${BUCKET}/?list-type=2&prefix=search/`, {
      headers: sign('GET', ''),
    });
    const body = await list.text();
    const keys = [...body.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
    console.log('objects under search/:', keys.length ? keys.join(', ') : '(none)');
  }
}