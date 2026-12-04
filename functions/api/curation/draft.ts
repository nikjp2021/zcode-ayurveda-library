/**
 * POST /api/curation/draft — draft the "what this record found" block.
 *
 *   { "key": "CEF8DEWC" }
 *
 * Same retrieval and grounding as /api/ask, so the draft is evidence-bound and
 * carries its citations. What differs is the destination: the answer goes back
 * to the editor, who reviews it and saves it as a pin's `findings`. Nothing is
 * published by calling this — a draft is not a post.
 *
 * Curators and admins only. The draft records nothing until an editor saves it
 * through /api/curation/save, which is also where review is recorded.
 */

import type { Env } from '../../_shared/json';
import { can, currentUser, json, preflight } from '../../_shared/json';
import { embed } from '../../_shared/embed';
import { vectorStore } from '../../_shared/vector';
import { complete } from '../../_shared/llm';

const MAX_ABSTRACT_CHARS = 4000;

const SYSTEM = `You are drafting an editorial note for a research library.

Write what the record actually reports — its design, population, and finding. Three
to five sentences. Cite the record as [1].

Rules:
- Only what the record contains. If it does not report an outcome, say so.
- No medical advice, no prescription, no dosage.
- No preamble, no "this record examines". Start with the finding.
- Plain language, but keep the technical term where it matters: "Rasna Saptaka
  Kashaya", "PAC-QOL", "double-dummy".`;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const session = await currentUser(request, env);
  if (!session) return json({ error: 'Sign in required.' }, 401);
  if (!can(session.role, 'curator')) {
    return json({ error: 'Curators and admins only.' }, 403);
  }
  if (!env.NVIDIA_API_KEY) {
    return json({ error: 'Drafting is not configured on this deployment.' }, 503);
  }
  if (!env.ZILLIZ_API_KEY && !env.VECTOR_INDEX) {
    return json({ error: 'Retrieval is not configured on this deployment.' }, 503);
  }

  const body = (await request.json().catch(() => null)) as { key?: string } | null;
  const key = (body?.key || '').trim().slice(0, 64);
  if (!key) return json({ error: 'A Zotero item key is required.' }, 400);

  try {
    const store = vectorStore(env);

    // Retrieve with the title rather than the key: the embedding space is over
    // titles and abstracts, and a bare key says nothing about subject matter.
    const keyDoc = await env.DB.prepare(`SELECT title FROM zotero_items WHERE zotero_key = ?`)
      .bind(key)
      .first<{ title: string | null }>();
    const query = keyDoc?.title || key;

    const { vectors: byTitle } = await embed(env, [query]);
    const matches = await store.query(byTitle[0], Math.min(4, store.maxTopK));

    if (!matches.length) {
      return json({ error: `No records match ${key}.`, key });
    }

    const anchor = matches.find((m) => m.id === key) || matches[0];
    const meta = anchor.metadata || {};

    const full = String((meta.abstract as string) || '');
    const fragment = String((meta.b as string) || '');
    const abstract = (full.length > 400 ? full : fragment).slice(0, MAX_ABSTRACT_CHARS);

    if (!abstract.trim()) {
      return json({
        error: `${key} has no abstract in the collection, so there is nothing to draft from.`,
        key,
      });
    }

    const draft = await complete({
      apiKey: env.NVIDIA_API_KEY,
      messages: [
        { role: 'system', content: SYSTEM },
        {
          role: 'user',
          content:
            `Title: ${String(meta.t || '')}\n` +
            `Authors: ${String(meta.a || '')}\n` +
            `Journal: ${String(meta.j || '')} ${meta.y ? `(${meta.y})` : ''}\n\n` +
            `Abstract:\n${abstract}`,
        },
      ],
      maxTokens: 900,
      temperature: 0.2,
    });

    return json({
      key,
      draft,
      title: String(meta.t || ''),
      grounded: full.length > 400 ? 'full' : 'fragment',
      // The citations the draft rests on, so the editor can check it.
      sources: matches.map((m) => ({ id: m.id, title: m.metadata?.t, score: m.score })),
      draftedFor: session.email,
    });
  } catch (err) {
    return json({ error: (err as Error).message, key }, 200);
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();