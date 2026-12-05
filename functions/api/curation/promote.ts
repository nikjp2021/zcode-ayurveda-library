/**
 * POST /api/curation/promote { key } — make a Zotero record a first-class one.
 *
 * This is the missing half of "I found a post nobody has categorised yet".
 * Until now, a record outside the four theme collections could be *seen* (via
 * /api/zotero/search) but never *used*: pinning it wrote a pin against a key the
 * mirror has never held, which publishes a card with nothing behind it, and the
 * editor had no abstract to draft from.
 *
 * Zotero is read-only on this key, so the record is copied out of Zotero and
 * into our own store — four writes, in the order that keeps each one true:
 *
 *   1. D1 `zotero_items`   the record itself, so drafts, ASK AI and the
 *                          status board's count all know it exists. The
 *                          upsert keeps an existing row's pillar, so promoting
 *                          an already-categorised record cannot erase it.
 *   2. R2 `search/docs.json` the keyword index the console searches, rebuilt
 *                          from D1 the same way the nightly worker rebuilds it.
 *                          Without this the promoted record is invisible on
 *                          the next search.
 *   3. the vector store    one 384-dim vector, so semantic search and ASK AI
 *                          find it. Embedding is per record, not a batch job,
 *                          so this is one call, not a nightly one.
 *   4. an audit row        who promoted what, when.
 *
 * Nothing is written back to Zotero, and nothing is indexed that was not asked
 * for: this is one record, promoted once.
 *
 * Curators and admins only. Requires ZOTERO_LIBRARY_ID and ZOTERO_API_KEY.
 */

import type { Env } from '../../_shared/json';
import { audit, can, currentUser, json, preflight } from '../../_shared/json';
import { embed } from '../../_shared/embed';
import { vectorStore } from '../../_shared/vector';

const ZOTERO_BASE = 'https://api.zotero.org';
const INDEX_KEY = 'search/docs.json';

interface ZoteroItem {
  key: string;
  version: number;
  data: {
    itemType: string;
    title?: string;
    creators?: { creatorType?: string; firstName?: string; lastName?: string; name?: string }[];
    date?: string;
    publicationTitle?: string;
    DOI?: string;
    url?: string;
    abstractNote?: string;
    tags?: { tag: string }[];
    collections?: string[];
  };
}

const EXCLUDED = new Set(['attachment', 'note']);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign-in required.' }, 401);
  if (!can(session.role, 'curator')) return json({ error: 'Curators and admins only.' }, 403);

  const body = (await request.json().catch(() => null)) as { key?: string } | null;
  const key = (body?.key || '').trim().slice(0, 64);
  if (!/^[A-Za-z0-9]{6,12}$/.test(key)) return json({ error: 'A Zotero item key is required.' }, 400);

  if (!env.ZOTERO_LIBRARY_ID || !env.ZOTERO_API_KEY) {
    return json({ ok: false, error: 'Zotero credentials are not set on this deployment.' }, 503);
  }

  // ── 1. Read the record out of Zotero ──────────────────────────────
  let item: ZoteroItem;
  try {
    const res = await fetch(`${ZOTERO_BASE}/groups/${env.ZOTERO_LIBRARY_ID}/items/${key}`, {
      headers: { 'Zotero-API-Version': '3', 'Zotero-API-Key': env.ZOTERO_API_KEY },
      signal: AbortSignal.timeout(20000),
    });
    if (res.status === 404) return json({ ok: false, error: `Zotero has no item ${key}.` }, 404);
    if (!res.ok) return json({ ok: false, error: `Zotero returned HTTP ${res.status}.` }, 200);
    item = (await res.json()) as ZoteroItem;
  } catch (err) {
    return json({ ok: false, error: `Could not reach Zotero: ${(err as Error).message}` }, 200);
  }

  if (EXCLUDED.has(item.data.itemType)) {
    return json({ ok: false, error: `A ${item.data.itemType} is not a record that can be promoted.` }, 400);
  }

  const authors = (item.data.creators || [])
    .filter((c) => c.creatorType === 'author' || c.creatorType === 'contributor')
    .map((c) => c.name || [c.firstName, c.lastName].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(', ');
  const yearMatch = /(\d{4})/.exec(item.data.date || '');
  const title = item.data.title || 'Untitled record';

  // ── 2. D1: the record becomes a row ───────────────────────────────
  const already = await env.DB.prepare(
    `SELECT 1 AS n FROM zotero_items WHERE zotero_key = ? LIMIT 1`,
  ).bind(key).first<{ n: number }>();

  // Pillar is only ever set, never cleared: a record that already has a theme
  // keeps it, because promotion is not a way to re-file anything.
  await env.DB.prepare(
    `INSERT INTO zotero_items (zotero_key, title, authors, year, publication, tags, pillar, doi, url, abstract)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
     ON CONFLICT(zotero_key) DO UPDATE SET
       title = excluded.title, authors = excluded.authors, year = excluded.year,
       publication = excluded.publication, tags = excluded.tags, doi = excluded.doi,
       url = excluded.url, abstract = excluded.abstract, updated_at = datetime('now')`,
  )
    .bind(
      key,
      title,
      authors,
      yearMatch ? Number(yearMatch[1]) : null,
      item.data.publicationTitle || '',
      (item.data.tags || []).map((t) => t.tag).join(', '),
      item.data.DOI || '',
      item.data.url || '',
      item.data.abstractNote || '',
    )
    .run();

  // ── 3. R2: the keyword index, rebuilt from D1 ─────────────────────
  // The console searches this file, so a record that is not in it cannot be
  // found on the next search — which is exactly the "I found it and then lost
  // it again" failure this is meant to prevent.
  let indexed = false;
  let docCount = 0;
  if (env.BUCKET) {
    try {
      const rows = await env.DB.prepare(
        `SELECT zotero_key, title, authors, year, publication, tags, pillar, doi, url, abstract
           FROM zotero_items`,
      ).all<Record<string, unknown>>();
      const docs = (rows.results || []).map((r) => ({
        i: r.zotero_key as string,
        t: r.title as string,
        a: String(r.authors || '').split(', ').filter(Boolean),
        y: r.year as number | undefined,
        j: r.publication as string | undefined,
        p: r.pillar as string | undefined,
        g: String(r.tags || '').split(', ').filter(Boolean),
        d: r.doi as string | undefined,
        u: r.url as string | undefined,
        b: String(r.abstract || '').slice(0, 240),
        abstract: String(r.abstract || ''),
      }));
      docCount = docs.length;
      await env.BUCKET.put(INDEX_KEY, JSON.stringify({ docs }), {
        httpMetadata: { contentType: 'application/json' },
      });
      indexed = true;
    } catch {
      // The record is already in D1; a failed index write is reported, not hidden.
    }
  }

  // ── 4. Vectors: one record, one embedding ─────────────────────────
  // The store's shape is { id, values, metadata }, and the metadata keys are the
  // ones /api/ask reads back: t, a, y, j, p, g, b, abstract. `zkey` is added by
  // the adapter itself, so it is not set here.
  let embedded = false;
  try {
    const text = [title, authors, item.data.publicationTitle || '', item.data.abstractNote || '']
      .filter(Boolean)
      .join('\n');
    const { vectors } = await embed(env, [text]);
    await vectorStore(env).upsert([
      {
        id: key,
        values: vectors[0],
        metadata: {
          t: title,
          a: authors,
          y: yearMatch ? Number(yearMatch[1]) : null,
          j: item.data.publicationTitle || '',
          p: null,
          g: (item.data.tags || []).map((t) => t.tag).slice(0, 8),
          b: String(item.data.abstractNote || '').slice(0, 240),
          abstract: String(item.data.abstractNote || ''),
        },
      },
    ]);
    embedded = true;
  } catch {
    // Semantic search failing does not undo the promotion: keyword search, the
    // editor and the archive all work without it, and the nightly worker will
    // re-embed anything it finds unplaced.
  }

  await audit(env, session.email, 'record.promote', key, {
    title,
    authors,
    already: Boolean(already?.n),
    indexed,
    embedded,
  });

  return json({
    ok: true,
    key,
    title,
    authors,
    year: yearMatch ? Number(yearMatch[1]) : null,
    // True when this record was already in D1: promoting it again updates the
    // index and vectors but does not create anything.
    alreadyPresent: Boolean(already?.n),
    indexed,
    embedded,
    docs: docCount,
    message: already?.n
      ? 'That record was already in the collection — its index and vectors were refreshed.'
      : 'Promoted. It is now in the collection: searchable, pinnable, and editable.',
  });
};

export const onRequestOptions: PagesFunction<Env> = () => preflight();