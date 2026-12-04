/**
 * goal-vector-sync — the nightly re-indexing job.
 *
 * Cloudflare Pages Functions cannot host a scheduled handler (Cron Triggers are
 * a Workers feature), so the schedule lives on its own small Worker and shares
 * the same D1, R2, Vectorize and Workers AI account as the site.
 *
 *   nightly:  0 3 * * *   (03:00 UTC — quiet hours for the Zotero API)
 *   manual:   POST /sync   (also useful from a deploy hook or CI)
 *
 * What it does each run:
 *   1. Reads the current Zotero item list from the search index the site already
 *      publishes on its own /api/search-index — one request, no auth, and
 *      it is the same data the site searches, so index and site cannot drift.
 *   2. Asks Vectorize which keys it already holds.
 *   3. Embeds only the missing or changed ones, in batches, with Workers AI.
 *   4. Upserts them with the metadata the UI needs to render a result row.
 *   5. Records a run row in D1 so the admin can see the last sync and its size.
 *
 * Failures are deliberate: if the embedding quota is exhausted the run records
 * `status = failed` and exits 0, so the cron is not retried into a rate limit
 * every night. The next run picks up the same delta.
 */

export interface Env {
  AI: Ai;
  ZILLIZ_API_KEY?: string;
  ZILLIZ_HOST?: string;
  ZILLIZ_COLLECTION?: string;
  VECTOR_INDEX?: VectorizeIndex;
  DB: D1Database;
  /** Full URL of the live site, e.g. https://goal-ayurveda-library.pages.dev */
  SITE_URL: string;
  /** Optional: shared secret so POST /sync cannot be triggered by strangers. */
  SYNC_TOKEN?: string;
  EMBED_MODEL?: string;
}

const PRIMARY_MODEL = '@cf/baai/bge-small-en-v1.5';
import { EMBED_DIMENSION, store as pickVectorStore } from './store';
const EMBED_BATCH = 100;
/** Items embedded per run. Keeps one invocation well inside Worker CPU limits. */
/** Records embedded per run. A full rebuild of ~11k records is then ~6 nights. */
const MAX_PER_RUN = 2000;

interface IndexDoc {
  i: string;
  t: string;
  a?: string[];
  y?: number | string;
  j?: string;
  p?: string;
  g?: string[];
  b?: string;
  d?: string;
  u?: string;
}

function documentText(doc: IndexDoc): string {
  return [doc.t, (doc.a || []).join(', '), doc.j, (doc.b || '').slice(0, 1200)]
    .filter(Boolean)
    .join('\n');
}

function metadataFor(doc: IndexDoc): Record<string, unknown> {
  // Vectorize caps indexed metadata per vector; keep only what search renders
  // and filters on. Full records live in R2 and are looked up by Zotero key.
  return {
    k: doc.i,
    t: doc.t,
    a: (doc.a || []).slice(0, 4).join(', '),
    y: doc.y || null,
    j: doc.j || null,
    p: doc.p || null,
    g: (doc.g || []).slice(0, 8),
  };
}

async function embed(env: Env, texts: string[]): Promise<number[][]> {
  const model = env.EMBED_MODEL || PRIMARY_MODEL;
  const out = (await env.AI.run(model, { text: texts })) as { data?: number[][] };
  const vectors = out?.data || [];
  for (const v of vectors) {
    if (v.length !== EMBED_DIMENSION) {
      throw new Error(`Model ${model} produced ${v.length}-dimension vectors; ${EMBED_DIMENSION} required.`);
    }
  }
  return vectors;
}

async function runSync(env: Env): Promise<Record<string, unknown>> {
  const started = Date.now();

  // 1. The site's own published record index — no Zotero credentials needed
  //    here, and the searchable set is definitionally the one the site searches.
  const site = env.SITE_URL.replace(/\/$/, '');
  // /api/search-index is the R2-backed source the site itself searches. Reading
  // the old static /data/search-index.json instead indexed a stale copy that no
  // longer ships — Cloudflare kept serving it from edge cache.
  const res = await fetch(`${site}/api/search-index`, {
    headers: { 'User-Agent': 'goal-vector-sync/1.0' },
  });
  if (!res.ok) throw new Error(`Could not read the search index: HTTP ${res.status}`);
  const payload = (await res.json()) as { docs?: IndexDoc[] };
  // Scan the whole collection; MAX_PER_RUN caps what ONE run embeds, never what
  // it considers. Capping the scan meant later records were never indexed at all.
  const docs: IndexDoc[] = payload.docs || [];

  const keys = docs.map((d) => d.i);
  if (!keys.length) return { status: 'noop', reason: 'search index was empty', docs: 0 };

  // 2. What is already indexed? D1 answers this in one query. Probing Vectorize
  //    instead costs 125 getByIds calls (the binding caps at 20 ids each) and
  //    does not complete inside a Worker invocation.
  const store = pickVectorStore(env);
  let rekeyed = 0;
  const have = new Set<string>();
  const recorded = await env.DB.prepare(
    `SELECT zotero_key FROM vector_items WHERE index_name = ?`,
  )
    .bind(store.indexName)
    .all<{ zotero_key: string }>();
  for (const row of recorded.results || []) have.add(row.zotero_key);

  // Repair: rows written before the store moved to Zilliz carry the Vectorize
  // index name, so they never match this job's filter and the whole collection
  // would be re-embedded every night. The UPDATE is idempotent, so it can safely
  // run whenever stale rows are found rather than needing a separate backfill.
  const stale = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM vector_items WHERE index_name <> ?`,
  )
    .bind(store.indexName)
    .first<{ n: number }>();
  if (stale && stale.n > 0) {
    await env.DB.prepare(`UPDATE vector_items SET index_name = ? WHERE index_name <> ?`)
      .bind(store.indexName, store.indexName)
      .run();
    // Surfaces in the sync response so the repair is visible, not silent.
    rekeyed = stale.n;
  }

  const missing = docs.filter((d) => !have.has(d.i));
  const backlog = missing.length;
  const todo = missing.slice(0, MAX_PER_RUN);
  if (!todo.length) {
    return { status: 'ok', reason: 'index already up to date', docs: keys.length, embedded: 0, backlog: 0 };
  }

  // 3–4. Embed and upsert. Batches are sequential because both Workers AI and
  //    Vectorize upserts are the parts worth not racing.
  let embedded = 0;
  for (let i = 0; i < todo.length; i += EMBED_BATCH) {
    const batch = todo.slice(i, i + EMBED_BATCH);
    const vectors = await embed(env, batch.map(documentText));

    const records = batch.map((doc, k) => ({
      id: doc.i,
      values: vectors[k],
      metadata: metadataFor(doc),
    }));

    await store.upsert(records);

    // Only after the vectors are durably stored do we record them, so a failed
    // run retries rather than silently leaving a hole in the index.
    const marks = records.map((r) =>
      env.DB.prepare(
        `INSERT INTO vector_items (zotero_key, index_name, model) VALUES (?, ?, ?)
         ON CONFLICT(zotero_key) DO UPDATE SET indexed_at = datetime('now')`,
      ).bind(r.id, store.indexName, env.EMBED_MODEL || PRIMARY_MODEL),
    );
    await env.DB.batch(marks);

    embedded += batch.length;
  }

  return {
    status: 'ok',
    docs: keys.length,
    alreadyIndexed: have.size,
    embedded,
    remaining: backlog - embedded,
    ...(rekeyed ? { rekeyed } : {}),
    ms: Date.now() - started,
    store: store.provider,
    // Writing to Vectorize does not refresh what the site queries when Zilliz is
    // configured, so the audit row records the distinction.
    servesSearch: store.provider === 'zilliz',
  };
}

async function recordRun(env: Env, result: Record<string, unknown>, error?: unknown) {
  try {
    await env.DB.prepare(
      `INSERT INTO audit_log (actor, action, target, detail)
       VALUES ('system', 'vector.sync', ?, ?)`,
    )
      .bind(
        String(result.status ?? 'unknown'),
        JSON.stringify({
          ...result,
          triggeredBy: 'cron',            // overwritten when called over HTTP
          error: error ? (error as Error).message : undefined,
          // Whether this run wrote to the store the site actually queries.
          servesSearch: result.servesSearch,
          at: new Date().toISOString(),
        }),
      )
      .run();
  } catch {
    /* logging must never break the job */
  }
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(
      runSync(env)
        .then((r) => recordRun(env, r))
        .catch((err) => recordRun(env, { status: 'failed' }, err)),
    );
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health: the schedule is only useful if someone can see it is alive.
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, worker: 'goal-vector-sync' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname !== '/sync') {
      return new Response('Not found', { status: 404 });
    }
    if (request.method !== 'POST') {
      return new Response('POST only', { status: 405 });
    }
    // When SYNC_TOKEN is set, the manual endpoint is not public.
    if (env.SYNC_TOKEN) {
      const given = request.headers.get('Authorization') || '';
      if (given !== `Bearer ${env.SYNC_TOKEN}`) {
        return new Response('Unauthorized', { status: 401 });
      }
    }

    try {
      const result = await runSync(env);
      await recordRun(env, { ...result, triggeredBy: 'http' });
      return new Response(JSON.stringify(result, null, 2), {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      await recordRun(env, { status: 'failed', triggeredBy: 'http' }, err);
      return new Response(JSON.stringify({ status: 'failed', error: (err as Error).message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },
};