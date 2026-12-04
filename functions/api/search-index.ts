/**
 * GET /api/search-index — serve the keyword search index from R2.
 *
 * The full collection is ~12,500 records; as one JSON payload that is roughly
 * 12 MB, which is not something a visitor should download with the page. The
 * inline payload kept on the page is only the meta + facets (about 5 KB) — the
 * pillar, year and tag dropdowns and the item count — and the document records
 * themselves are fetched from here, once, on first interaction.
 *
 * The response is cached hard at the edge: it only changes when the collection
 * is re-synced, and the build rewrites the object key to a fresh version when
 * it does.
 */

import type { Env } from '../_shared/json';
import { json, preflight } from '../_shared/json';

/**
 * The stable object key. scripts/upload-index.mjs writes both this and a
 * content-hashed alias, so the API and the uploader can never disagree about
 * the name — and a re-sync that changes nothing re-uses the same object.
 */
const STABLE_KEY = 'search/docs.json';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (!env.BUCKET) {
    return json({ configured: false, error: 'Object storage is not bound to this deployment.' }, 503);
  }

  try {
    const object = await env.BUCKET.get(STABLE_KEY);
    if (!object) {
      // Diagnose rather than assert: report whether the binding sees the bucket
      // at all and what it can list, so a missing object is distinguishable from
      // a binding pointed at the wrong bucket.
      const listed = await env.BUCKET.list({ prefix: 'search/', limit: 10 }).then((r) => ({
        keys: (r.objects || []).map((o) => o.key),
        truncated: r.truncated,
      }));
      return json(
        {
          configured: false,
          error: 'The keyword index has not been uploaded yet.',
          diag: { wantedKey: STABLE_KEY, bucketBound: Boolean(env.BUCKET), listed },
        },
        503,
      );
    }

    const body = await object.text();

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        // Immutable-ish: the object key changes on every re-sync, so a long
        // cache never serves a stale index.
        'Cache-Control': 'public, max-age=86400, s-maxage=604800',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err) {
    return json({ configured: false, error: (err as Error).message }, 500);
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();