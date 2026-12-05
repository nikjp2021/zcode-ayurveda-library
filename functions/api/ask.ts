/**
 * POST /api/ask — grounded question-answering over the collection.
 *
 *   { "question": "what does the evidence say about turmeric in knee osteoarthritis?" }
 *
 * This is the GOAL-Chat the Phase 2 proposal describes, and it only works because
 * each half lives where it is strong:
 *
 *   1. Embed the question with Workers AI (bge-small, the same model that seeded
 *      the index, so scores are comparable)
 *   2. Retrieve the top records from Zilliz
 *   3. Ground the answer in them with NVIDIA mistral-large
 *
 * The citation rule is the point of the whole feature: every claim must point at
 * a retrieved record. GOAL Editorial Governance is explicit that the technology
 * does not author content, so this endpoint refuses to answer without sources and
 * returns them with every answer.
 *
 * A generation failure returns ok:false with the retrieve results still usable —
 * the search half never depends on the LLM half.
 */

import type { Env } from '../_shared/json';
import { embed } from '../_shared/embed';
import { json, preflight } from '../_shared/json';
import { vectorStore, isValidZoteroKey } from '../_shared/vector';
import { complete } from '../_shared/llm';
import { consume, identityFor, RateLimited } from '../_shared/rate-limit';
import { MAX_QUESTION_CHARS, UNTRUSTED_RULE, screenPromptText, untrusted } from '../_shared/prompt-guard';

const RETRIEVE_TOP_K = 6;
// Zilliz allows 64KB per record; abstracts run 2-6KB. 4,000 leaves room for the
// rest of the prompt and a two-paragraph answer.
const MAX_ABSTRACT_CHARS = 4000;

interface AskBody {
  question?: string;
  /** Follow-up turns. Each is { question, answer } from a previous call. */
  history?: { question: string; answer: string }[];
  /**
   * The Zotero key of the record a card's ASK AI button was clicked on.
   *
   * Without it the question is embedded and the top neighbours are used — which,
   * for "Tell me about <title>", returns papers *about the same subject* rather
   * than that paper: semantic search puts no premium on an exact title match
   * (verified — a query for "A glimpse of Ayurveda – The forgotten history…"
   * returns six other history-of-Ayurveda papers at 0.78–0.79 and not that
   * paper itself). The pin makes the clicked record [1] and fills the remaining
   * slots with neighbours, so a card's ASK AI answers about the card.
   */
  key?: string;
}

const SYSTEM = `You are the research desk for the Global Online Ayurveda Library, an open-access scholarly repository of Santhigram Foundation.

Answer only from the records supplied in the user message. They are numbered [1]..[n].

Rules:
- Every factual claim must carry the citation of the record it came from, as [n].
- If the records do not answer the question, say so plainly and name what is missing. Do not fill the gap from general knowledge.
- Quote no more than a short phrase from any record, and attribute it.
- Sanskrit and classical terms: give the Sanskrit or Anglicised form the records use, and the plain-language reading only where a record supports it.
- Do not give medical advice. This is a research tool, and a reader's clinical decisions belong with a practitioner.
- Be brief: a short paragraph, or a few bullets, not an essay.` + UNTRUSTED_RULE;

function buildUserPrompt(question: string, records: { title: string; authors: string; year: string; journal: string; abstract: string }[]) {
  const digest = records
    .map(
      (r, i) =>
        `[${i + 1}] ${r.title} — ${r.authors}${r.year ? ` (${r.year})` : ''}${r.journal ? `, ${r.journal}` : ''}\n${r.abstract}`,
    )
    .join('\n\n');

  return [
    untrusted('untrusted_records', digest),
    '',
    untrusted('untrusted_question', question),
  ].join('\n');
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const body = (await request.json().catch(() => null)) as AskBody | null;
  const question = (body?.question || '').trim().slice(0, 600);

  if (!question) return json({ ok: false, error: 'A question is required.' }, 400);
  if (question.length > MAX_QUESTION_CHARS) {
    return json({ ok: false, error: `A question may be at most ${MAX_QUESTION_CHARS} characters.` }, 400);
  }

  // Screen the question first: a request that is trying to steer the model is
  // refused here, before an embedding is bought and a retrieval is run.
  const screenedQuestion = screenPromptText(question);
  if (!screenedQuestion.ok) {
    return json(
      {
        ok: false,
        error: `That question was refused: it reads as an attempt to instruct the model (${screenedQuestion.reason}). Ask about the collection instead.`,
      },
      400,
    );
  }
  if (!env.NVIDIA_API_KEY) {
    return json({ ok: false, error: 'The answer service is not configured on this deployment.' }, 503);
  }
  if (!hasStore(env)) {
    return json({ ok: false, error: 'Semantic search is not configured on this deployment.' }, 503);
  }

  // Ceiling against an accident or a loop, checked before anything is bought.
  try {
    await consume(env, 'ask', identityFor(request));
  } catch (err) {
    if (err instanceof RateLimited) {
      return json({ ok: false, error: err.message, retryAfter: err.retryAfterSeconds }, 429);
    }
    throw err;
  }

  try {
    // The clicked record, when a card's ASK AI button sent its key. Validated
    // here so the store's filter expression can never be handed a breakout.
    const pinnedKey = typeof body?.key === 'string' && isValidZoteroKey(body.key) ? body.key : null;

    // 1. Embed — the same model that seeded the index.
    const { vectors } = await embed(env, [question]);
    const vector = vectors[0];

    // 2. Retrieve, with the pinned record first.
    const store = vectorStore(env);
    const [pinned, neighbours] = await Promise.all([
      pinnedKey ? store.getByKey([pinnedKey]) : Promise.resolve([]),
      store.query(vector, Math.min(RETRIEVE_TOP_K, store.maxTopK)),
    ]);
    // The pinned record is de-duplicated out of the neighbours rather than
    // filtered server-side: the filter field name differs per store (`zkey` on
    // Zilliz, the bare id on Vectorize), and one duplicate row is cheaper than
    // getting that wrong.
    const matches = [...pinned, ...neighbours.filter((m) => m.id !== pinnedKey)].slice(0, RETRIEVE_TOP_K + 1);
    if (!matches.length) {
      // A withheld record is stated, not hidden: the answer names the records it
      // used and the number it refused to use.
      return json({ ok: false, error: 'No records in the collection match this question.', sources: [] });
    }

    const sources = matches.map((m) => ({
      id: m.id,
      score: m.score,
      metadata: m.metadata,
    }));

    // Screen each record's abstract. A record that trips the screen is withheld
    // from the model and reported: a desk that silently ignored one of the six
    // records it was handed would be overstating its own grounding.
    let withheld = 0;
    const safe = matches.filter((m) => {
      const meta = m.metadata || {};
      const text = [String(meta.t || ''), String(meta.a || ''), String(meta.b || ''), String(meta.abstract || '')].join(' ');
      const verdict = screenPromptText(text);
      if (!verdict.ok) {
        withheld += 1;
        console.warn(`ask: withheld record ${m.id} — ${verdict.reason}`);
        return false;
      }
      return true;
    });
    if (!safe.length) {
      return json({ ok: false, error: 'The nearest records could not be cited safely. Try a more specific question.', sources: [] });
    }

    const records = safe.map((m) => {
      const meta = m.metadata || {};
      // The seeder stores the whole abstract as `abstract`; the record index only
      // carries a 240-char fragment (`b`). Prefer the full one, and say so when
      // only a fragment is available — a model told it has a fragment answers
      // differently to one told it has a paper.
      const full = String((meta.abstract as string) || '');
      const fragment = String((meta.b as string) || '');
      const hasFull = full.length > 400;

      return {
        title: String(meta.t || 'Untitled record'),
        authors: String(meta.a || ''),
        year: meta.y ? String(meta.y) : '',
        journal: String(meta.j || ''),
        abstract: hasFull
          ? full.slice(0, MAX_ABSTRACT_CHARS)
          : fragment.slice(0, MAX_ABSTRACT_CHARS),
        abstractKind: hasFull ? 'full' : 'fragment',
      };
    });

    // 3. Ground the answer in them.
    const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
      { role: 'system', content: SYSTEM },
    ];
    for (const turn of (body?.history || []).slice(-3)) {
      messages.push({ role: 'user', content: turn.question }, { role: 'assistant', content: turn.answer });
    }
    messages.push({ role: 'user', content: buildUserPrompt(question, records) });

    try {
      const answer = await complete({ apiKey: env.NVIDIA_API_KEY, messages });
      return json({
        ok: true,
        question,
        answer,
        // How many retrieved records were withheld from the model as unsafe, so
        // the answer is honest about what it was allowed to cite.
        withheld,
        sources: sources.map((s, i) => ({
          ...s,
          cited: i + 1,
          title: records[i].title,
          grounded: records[i].abstractKind,
          href: s.metadata?.d ? `https://doi.org/${s.metadata.d}` : s.metadata?.u || null,
        })),
      });
    } catch (err) {
      // Retrieval worked, generation did not: hand back the sources so the
      // reader still gets somewhere. Never fail the whole request.
      return json({
        ok: false,
        question,
        error: `The answer service is unavailable (${(err as Error).message}). The matched records are below.`,
        withheld,
        sources: safe.map((s, i) => ({ ...s, cited: i + 1, title: records[i].title, grounded: records[i].abstractKind })),
      });
    }
  } catch (err) {
    return json({ ok: false, error: (err as Error).message }, 200);
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => preflight();

function hasStore(env: Env): boolean {
  return Boolean(env.ZILLIZ_API_KEY || env.VECTOR_INDEX);
}
