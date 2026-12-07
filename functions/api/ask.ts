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
import { expand, fold, GLOSSARY, englishKeywords, matchesIn } from '../_shared/glossary';

const RETRIEVE_TOP_K = 6;
// Zilliz allows 64KB per record; abstracts run 2-6KB. 4,000 leaves room for the
// rest of the prompt and a two-paragraph answer.
const MAX_ABSTRACT_CHARS = 4000;
/**
 * A cosine neighbour below this is not a neighbour.
 *
 * Measured on the curator's four cases: the useful records land 0.75–0.83 and
 * the padding lands 0.52–0.65. A floor at 0.68 keeps the first family and drops
 * the second, and the dropped count is reported rather than hidden — a reader
 * shown five unrelated papers with no explanation is worse off than one told
 * "nothing else was close".
 */
const NEIGHBOUR_FLOOR = 0.68;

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
        // An absent abstract is stated in the digest. A record the model is told
        // nothing about is one it will either invent around or answer thinly.
        `[${i + 1}] ${r.title} — ${r.authors}${r.year ? ` (${r.year})` : ''}${r.journal ? `, ${r.journal}` : ''}\n${r.abstract || '[no abstract is held for this record in the collection — only its citation is available]'}`,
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

    // Expand the question with the curator's glossary before anything is embedded.
    // "visha" and "Visha Chikitsa" are the same concept to a reader and different
    // vectors to a model; the glossary is the curated map between them.
    const expanded = expand(question);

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

    // 1. The record a card was clicked on, fetched first because everything
    //    else depends on it.
    const store = vectorStore(env);
    const pinned = pinnedKey ? await store.getByKey([pinnedKey]) : [];

    // 2. Embed — and WHAT is embedded is the fix for the curator's four cases.
    //    A card's ASK AI button asks "tell me about <title>", which is the title
    //    in the visitor's words. The record's own title, authors, journal and
    //    abstract are the title in the authors' words, and they live in the same
    //    embedding space. Retrieving on the record's text finds its subject
    //    family; retrieving on the question finds whatever the question's
    //    phrasing happens to sit near.
    const pinnedMeta = pinned.length ? (pinned[0].metadata || {}) : {};
    const recordText = pinned.length
      ? [
          String(pinnedMeta.t || ''),
          String(pinnedMeta.a || ''),
          String(pinnedMeta.j || ''),
          // The full abstract when the store holds one, the fragment otherwise.
          String(pinnedMeta.abstract || pinnedMeta.b || ''),
        ]
          .filter(Boolean)
          .join('\n')
      : '';
    // Expanded on both sides. Unpinned: the question, expanded. Pinned: the record's
    // own text, expanded — which is what reaches the sibling records a human would
    // expect, for the same reason.
    const neighbourSource = pinned.length && recordText ? recordText : question;
    const neighbourQuery = expand(neighbourSource).text;

    // A second retrieval on the glossary aliases ALONE, when any matched. The
    // measurement that forced this is in git: aliases appended to a title lower
    // the title's own score (0.943 → 0.845 for Matanga Lila, with the elephant
    // treatise still absent), while the same aliases on their own surface the
    // concept family (0.760 "Ayurveda for Animals", 0.759 and 0.754
    // "Hastyayurveda — a complete treatise on elephants", 0.735 "India's
    // Veterinary Ayurveda"). Two queries, one collection: the second costs one
    // embedding and one search against a free tier already paying for the first.
    const glossaryHits = matchesIn(question).concat(matchesIn(neighbourSource));
    // The concept query carries a few ENGLISH words from the matched entries'
    // aliases. Four measurements on the live endpoint forced this shape, in order:
    //
    //   aliases whole            -> generic "Ayurveda" records at 0.77, no elephant
    //                              record in the top six
    //   the Sanskrit compounds    -> the same: "Gajachikitsa" and "Hastyayurveda"
    //                              carry almost no signal to an English embedder
    //   all English keywords      -> dilute to 0.66, nothing above the floor
    //   two of them               -> 0.703 "Hastyayurveda - a complete treatise on
    //                              elephants", 0.692 "Animal-based medicines"
    //
    // The rule that yields those two: English words of six letters or more that
    // appear in the aliases of at least TWO matched entries. A word two entries
    // use is the subject; a word one entry uses is its spelling. A curator-supplied
    // English-gloss column would make this exact rather than inferred, and is worth
    // Built backwards from the question's own English words, through a reverse
    // index into the glossary. Measured on the live endpoint, for the elephant case:
    //
    //   "elephant" alone            -> 0.588, below the floor
    //   "elephant; medicine"        -> 0.703 "Hastyayurveda - a complete treatise
    //                                  on elephants", 0.692 "Animal-based medicines"
    //   all eight English keywords  -> 0.66, dilutes past the floor
    //
    // So: the question's English words pick the entries, the entries' English
    // words pick the query, and "medicine" arrives from GOAL-016 even though the
    // question never says it. A curator-supplied English-gloss column would make
    // this exact rather than inferred, and is worth asking for.
    const questionWords = [...new Set(
      fold(question)
        .split(' ')
        .filter((w) => w.length >= 6),
    )];
    // Entries named directly, plus any whose aliases name one of those words.
    const reached = matchesIn(question).concat(
      GLOSSARY.filter((e) =>
        questionWords.some((w) => e.aliases.some((a) => fold(a).indexOf(w) > -1)),
      ),
    );
    // Only the words the text does not already say, so the concept query adds
    // vocabulary rather than repeating the title.
    // At most two words, and why that number is measured rather than chosen:
    //
    //   "elephant; medicine"                  -> 0.703, the treatise  (the target)
    //   "elephant; pashu; medicine; hasty"    -> 0.678, the treatise
    //   "elephant; pashu"                     -> 0.665, no treatise
    //   eight English keywords                -> 0.66, nothing above the floor
    //
    // Each extra transliterated word costs about a hundredth, so the ceiling here
    // is the vocabulary, not the retrieval. Cross-entry frequency is the best
    // signal available without a curator-supplied English gloss: "elephant" and
    // "medicine" are what GOAL-015 and GOAL-016 share, while a transliteration
    // belongs to one entry. Two words, most shared first.
    const wordCount = new Map<string, Set<string>>();
    for (const e of reached) {
      for (const w of englishKeywords([e])) {
        if (!wordCount.has(w)) wordCount.set(w, new Set());
        wordCount.get(w)!.add(e.id);
      }
    }
    const conceptWords = [...wordCount.entries()]
      .sort((a, b) => b[1].size - a[1].size || b[0].length - a[0].length)
      .slice(0, 2)
      .map(([w]) => w);
    const conceptText = conceptWords.join('; ');
    const conceptResults = conceptText
      ? await store.query((await embed(env, [conceptText])).vectors[0], Math.min(RETRIEVE_TOP_K, store.maxTopK))
      : [];

    const { vectors } = await embed(env, [neighbourQuery]);
    const vector = vectors[0];

    // 3. Retrieve the neighbours, then apply the relevance floor to them. The
    //    pinned record is never floored: a card's ASK AI button means the reader
    //    asked about that record, so it is [1] whatever anything else scores.
    //
    //    Both pools, merged before the floor: a concept hit and a text hit are the
    //    same kind of evidence and are judged by the same threshold. The higher of
    //    the two scores survives, so a record found well by either query is not
    //    demoted by the other.
    const byId = new Map();
    for (const m of conceptResults) {
      const prev = byId.get(m.id);
      if (!prev || m.score > prev.score) byId.set(m.id, m);
    }
    const textHits = await store.query(vector, Math.min(RETRIEVE_TOP_K, store.maxTopK));
    for (const m of textHits) {
      const prev = byId.get(m.id);
      if (!prev || m.score > prev.score) byId.set(m.id, m);
    }
    const raw = [...byId.values()].sort((a, b) => b.score - a.score);

    // The expansion is reported, not hidden: the response says which glossary
    // entries widened the search, so a curator can see the mechanism working and
    // correct the glossary when it over-reaches.
    const glossaryUsed = [...new Set([...expanded.used, ...glossaryHits].map((e) => e.id))];
    // The pinned record is de-duplicated out of the neighbours rather than
    // filtered server-side: the filter field name differs per store (`zkey` on
    // Zilliz, the bare id on Vectorize), and one duplicate row is cheaper than
    // getting that wrong.
    const deduped = raw.filter((m) => m.id !== pinnedKey);
    const above = deduped.filter((m) => m.score >= NEIGHBOUR_FLOOR);
    const belowFloor = deduped.length - above.length;
    const neighbours = above.slice(0, RETRIEVE_TOP_K);
    const matches = [...pinned, ...neighbours].slice(0, RETRIEVE_TOP_K + 1);
    if (!matches.length) {
      // A withheld record is stated, not hidden: the answer names the records it
      // used and the number it refused to use.
      // The floor also produces this shape when a record is pinned but has no
      // close neighbours — which is information, not a failure, and the message
      // says so rather than "no records match".
      const message = pinned.length
        ? 'That record has no close neighbours in the collection — nothing else sits within ' +
          NEIGHBOUR_FLOOR + ' of its subject. The record itself is below.'
        : 'No records in the collection match this question.';
      return json({ ok: false, error: message, sources: [], belowFloor });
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
        // 'none' is a real state, not a failure: a record with no abstract in the
        // collection still has a title, a citation, and neighbours. It is reported
        // so the panel can say so, and the digest says so so the model is not left
        // to guess or to go thin.
        abstractKind: full ? 'full' : fragment ? 'fragment' : 'none',
        noAbstract: !full && !fragment,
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
        // Neighbours dropped for being too far away, and records with no abstract,
        // so the answer is honest about what it was allowed to cite.
        belowFloor,
        glossaryUsed,
        noAbstract: records.some((r) => r.noAbstract),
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
        belowFloor,
        noAbstract: records.some((r) => r.noAbstract),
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
