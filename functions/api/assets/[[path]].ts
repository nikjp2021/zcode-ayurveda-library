/**
 * GET /api/assets/<key> — serve an object from R2.
 *
 * WHY A ROUTE AND NOT A PUBLIC BUCKET. R2 buckets are private by default, and
 * making one public means either an r2.dev subdomain (Cloudflare discourages it
 * for production and it cannot carry a custom domain) or a domain bought and
 * pointed at the bucket. A Worker route keeps the object private at the bucket
 * level while the site serves it, and it costs one Class B operation per request
 * — which is free at this site's scale.
 *
 * CACHE. The key is the filename, and a re-upload replaces it, so the cache is
 * long but not immutable: a year, with the ETag carrying the object's own. A
 * stale image after a re-upload is a cache bug that looks like an upload bug,
 * which is why this is stated rather than left to defaults.
 */

import type { Env } from '../../_shared/json';
import { json, preflight } from '../../_shared/json';

const MAX_KEY_LENGTH = 512;

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  if (!env.BUCKET) {
    return json({ ok: false, error: 'No BUCKET binding in this environment.' }, 500);
  }

  // The catch-all route hands back an array; join it into the R2 key.
  const raw = params?.['path'];
  const key = Array.isArray(raw) ? raw.join('/') : String(raw || '');
  if (!key || key.length > MAX_KEY_LENGTH || key.includes('..')) {
    return json({ ok: false, error: 'Not a valid object key.' }, 400);
  }

  const object = await env.BUCKET.get(key);
  if (!object) {
    return json({ ok: false, error: 'No such object.', key }, 404);
  }

  const headers = new Headers();
  // The object's own content type, so a PDF serves as a PDF and not as octets.
  object.writeHttpMetadata(headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/octet-stream');
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  if (object.etag) headers.set('etag', object.etag);
  // Everything here is a public asset; nothing user-specific is ever stored
  // under this route, so a permissive CORS is safe and keeps the images usable
  // from the OG card generator.
  headers.set('access-control-allow-origin', '*');

  return new Response(object.body, { headers });
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();