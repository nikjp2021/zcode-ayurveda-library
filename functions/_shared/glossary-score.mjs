/**
 * Glossary scoring: how well a record answers a question, explainably.
 *
 * Written as .mjs so the Worker and the Node scripts share one implementation.
 *
 * WHY THIS IS NOT AN EMBEDDING
 *
 * The four flagged cases were all retrieval failures, and the glossary already
 * contained the answer for three of them — but `functions/_shared/glossary.ts`
 * had no call sites anywhere (verified: a repo-wide grep for `_shared/glossary'`
 * returns zero hits outside the offline scripts). The tool written to prevent
 * this was never wired in. This file is that wiring.
 *
 * THE SCORE
 *
 * A record is scored by how many glossary concepts it shares with the question,
 * weighted by how *specific* each concept is. Specificity is the thing the
 * flagged case #4 turned on:
 *
 *   "vrischika visha W.S.R. to keraliya visha chikitsa"  (the #4 question)
 *   matches  GOAL-002 Agada Tantra       — alias "Visha Chikitsa", a COMPOUND
 *           GOAL-064 Kriya              — alias "Chikitsa", a GENERIC word
 *
 * (IDs are v03. The v02 IDs this was first written against — GOAL-031 and
 * GOAL-022 — no longer name the same concepts: the curator renumbers between
 * exports, so a hardcoded ID goes stale and the doc with it. Match by name.)
 *
 * Both are real glossary hits. Going by "how many glossary terms matched" they
 * tie, and going by cosine they tie, and the answer comes out about medicine in
 * general instead of about scorpion venom. The tie-break that fixes it is the
 * compound: "Visha Chikitsa" is two words that belong together and name one
 * specialty, so it must score more than its parts would. That is instruction 1
 * of the curator's own Tech Guide — "expand searches across classical synonyms"
 * — read as a scoring rule rather than a string-append.
 *
 * So, per matched concept:
 *
 *   score(concept) = idf-ish weight × specificity
 *
 * where specificity comes from the shape of the alias that matched:
 *
 *   compound alias (≥2 words)     × 2.0   "Visha Chikitsa", "Ashva Chikitsa"
 *   primary term                  × 1.5   the curator's chosen name
 *   single alias                  × 1.0   "Chikitsa", "Nilakantha"
 *
 * and the weight comes from how many records in the corpus carry that concept —
 * a concept in 4 records says more than a concept in 2,000. The corpus
 * frequency is computed once by scripts/build-term-weights.mjs and read from
 * `term-weights.json`; it is never computed per request.
 *
 * A concept matched in the TITLE weighs double one matched in the abstract: the
 * title is what a record is *about*, the abstract is where it mentions things.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fold, containsVariant, buildTermIndex } from './translit.mjs';

/**
 * The glossary JSON, read with fs rather than imported.
 *
 * `import … with { type: 'json' }` is correct ESM but Node refuses a JSON import
 * without it in some versions and the Worker's bundler wants the opposite, so the
 * portable form is the one both accept. This runs once at module scope: 58
 * entries, microseconds.
 */
const HERE = dirname(fileURLToPath(import.meta.url));
const GLOSSARY = JSON.parse(readFileSync(join(HERE, 'glossary.json'), 'utf8')).entries || [];

/**
 * The skeleton index of every term and alias the curator maps.
 *
 * This is what makes skeleton matching SAFE, and it has to be passed to
 * `containsVariant` or the safety it provides is silently absent. `disease` and
 * `doses` both skeleton to "dss"; with this index, only terms the curator has
 * actually listed may match by skeleton, and the English collision cannot fire.
 *
 * It was not being passed: `containsVariant` accepted an `index` parameter and
 * every call site omitted it, so the gate read "no index → allow all" and the
 * false positive it existed to prevent went straight through. `test-translit.mjs`
 * asserts the opposite and reported true.
 */
const TERM_INDEX = buildTermIndex(GLOSSARY.flatMap((e) => [e.term, ...(e.aliases || [])]));

/** How much each shape of match contributes, relative to a single alias. */
const WEIGHT = { compound: 2.0, term: 1.5, alias: 1.0 };

/** A match in the title is worth more than one in the abstract. */
const TITLE_BONUS = 2.0;

/** Corpus frequencies, loaded by the build script. Absent means "no weighting". */
let CORPUS_FREQ = null;
try {
  // eslint-disable-next-line
  CORPUS_FREQ = (await import('./term-weights.json', { with: { type: 'json' } }).catch(() => null));
} catch {
  CORPUS_FREQ = null;
}

/** How rare a concept is in the corpus, as a weight. More common → less weight. */
function specificity(entry) {
  const freq = CORPUS_FREQ?.weights?.[entry.id];
  if (!freq || freq <= 0) return 1;
  // 1/log(1+n): a concept in 1 record weighs 1.0, in 100 about 0.22,
  // in 2000 about 0.14. Enough spread to reorder, not enough to erase.
  return 1 / Math.log(1 + freq);
}

/** The shape of the alias that matched, for its weight. */
function shapeOf(alias) {
  const words = fold(alias).split(/\s+/).filter(Boolean);
  if (words.length >= 2) return 'compound';
  return 'alias';
}

/**
 * Which glossary concepts a text carries, with where they were found.
 *
 * Returns [{ entry, shape, matched }] — enough to explain a score to a curator
 * without re-deriving it.
 */
export function conceptsIn(text) {
  const title = String(text?.t || '');
  const body = [text?.b, text?.abstract, text?.a].filter(Boolean).join(' ');
  const out = [];

  for (const entry of GLOSSARY) {
    if (entry.status && entry.status !== 'Active') continue;
    let best = null;

    // The primary term first: the curator's chosen name outranks an alias.
    if (title && containsVariant(title, entry.term, TERM_INDEX)) {
      best = { entry, shape: 'term', matched: entry.term, where: 'title' };
    }

    // Then aliases. A compound alias beats a single-word one.
    for (const alias of entry.aliases || []) {
      const shape = shapeOf(alias);
      const inTitle = title ? containsVariant(title, alias, TERM_INDEX) : false;
      const inBody = containsVariant(body, alias, TERM_INDEX);
      if (!inTitle && !inBody) continue;

      const candidate = { entry, shape, matched: alias, where: inTitle ? 'title' : 'body' };
      if (!best || better(candidate, best)) best = candidate;
    }

    if (best) out.push(best);
  }
  return out;
}

/** Which of two matches for the same concept is stronger. */
function better(a, b) {
  if ((a.where === 'title') !== (b.where === 'title')) {
    return a.where === 'title';
  }
  const wa = WEIGHT[a.shape];
  const wb = WEIGHT[b.shape];
  return wa > wb;
}

/**
 * The glossary score of one record against one question's concepts.
 *
 * `questionConcepts` is the output of conceptsIn() run on the *question*, so
 * the same fold and the same shape rules apply to both sides — a match is
 * symmetric, which is the only way a fold is honest.
 */
export function glossaryScore(record, questionConcepts) {
  const recordConcepts = conceptsIn(record);
  if (!recordConcepts.length || !questionConcepts.length) return 0;

  const byId = new Map(questionConcepts.map((c) => [c.entry.id, c]));
  let total = 0;
  const detail = [];

  for (const rc of recordConcepts) {
    const qc = byId.get(rc.entry.id);
    if (!qc) continue;

    const shapeWeight = WEIGHT[rc.shape];
    const whereWeight = rc.where === 'title' ? TITLE_BONUS : 1;
    const freqWeight = specificity(rc.entry);
    const contribution = shapeWeight * whereWeight * freqWeight;

    total += contribution;
    detail.push({
      id: rc.entry.id,
      term: rc.entry.term,
      matched: rc.matched,
      shape: rc.shape,
      where: rc.where,
      contribution: Number(contribution.toFixed(4)),
    });
  }

  return { score: Number(total.toFixed(4)), detail };
}

/**
 * Re-rank retrieved records by glossary score, keeping the cosine score.
 *
 * The two scores answer different questions and are combined rather than
 * swapped: cosine says "is this about the same subject", the glossary says
 * "does it carry the concept the question is actually asking about". Case #4 is
 * exactly a question where cosine is satisfied and the glossary is not.
 *
 * Returns the records in new order, each carrying `glossary` (score + detail)
 * and a `combined` score so the ordering is inspectable.
 */
export function rerank(records, questionText, alpha = 0.6) {
  const questionConcepts = conceptsIn({ t: questionText, b: questionText });
  if (!questionConcepts.length) return records;

  const scored = records.map((r) => {
    const g = glossaryScore(r, questionConcepts);
    const cosine = typeof r.score === 'number' ? r.score : 0;
    // Combined on the same 0..~1 scale: a glossary hit of ~2 is about the
    // weight of a cosine of ~0.9, which is where relevance starts.
    const combined = alpha * cosine + (1 - alpha) * Math.min(g.score / 2, 1) * cosine;
    return { ...r, glossary: g, combined: Number(combined.toFixed(6)) };
  });

  scored.sort((a, b) => b.combined - a.combined);
  return scored;
}

/**
 * Common English words that the glossary lists as aliases but that identify
 * no concept. "Medicine", "Internal Medicine", "General Medicine",
 * "Clinical Therapeutics" — a question containing "medicine" is not thereby
 * a question about Kayachikitsa.
 *
 * These are excluded from EXPANSION material. They are still legitimate
 * *index* vocabulary (a record titled "Internal Medicine" should be findable),
 * but appending them to a question adds nothing and costs real quality: on the
 * flagged cases, "Ancient Indian Medicine" matched GOAL-022's "General
 * Medicine" and pulled five unrelated diagnostics records into the top six,
 * turning a passing case into a failing one.
 */
const GENERIC_ALIASES = new Set([
  'medicine', 'internal medicine', 'general medicine', 'clinical therapeutics',
  'clinical manual', 'research tool', 'protocol',
]);

/**
 * Is an alias ENGLISH — the words the embedding model actually has signal for?
 *
 * This is not a preference, it is a measured finding from glossary.ts, recorded
 * on the live endpoint for the elephant case:
 *
 *   "a concept query of the Sanskrit aliases alone returns generic 'Ayurveda'
 *    records at 0.77 with no elephant record in the top six, while the English
 *    words from the same aliases return the right family (0.769 'Ayurveda for
 *    Animals', 0.759 'Hastyayurveda')."
 *
 * bge-small is an English embedder. "Gajashastra" carries almost no signal to
 * it and, worse, dilutes the "elephant" that does. So expansion material is
 * ORDERED English-first: within one entry, "Elephant Ayurveda" goes in before
 * "Gajashastra", because the first retrieves and the second does not.
 */
function isEnglish(form) {
  const words = fold(form).split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  return words.every((w) => !SANSSRIT_MARKERS.some((m) => w.indexOf(m) > -1));
}

/**
 * Is this alias specific enough to be worth appending to a question?
 *
 * A bare common English word is not a concept ("Medicine" is not Kayachikitsa).
 * Everything else — an English phrase like "Elephant Ayurveda", a Sanskrit
 * compound like "Visha Chikitsa", a Sanskrit-marked single word — is.
 */
/**
 * A bare English word that names no concept on its own. Not a stopword list —
 * the small set of words that appear as glossary aliases and carry no signal.
 */
const BARE_PROSE = new Set([
  'medicine', 'treatment', 'therapy', 'disease', 'care', 'study', 'review',
  'case', 'patient', 'patients', 'health', 'science', 'research', 'book',
  'text', 'chapter', 'ancient', 'modern', 'traditional', 'clinical',
]);

function isSpecific(form) {
  const f = fold(form);
  if (!f) return false;
  if (GENERIC_ALIASES.has(f)) return false;
  const words = f.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return true;
  // A single word counts when it carries a Sanskrit marker ("Gajashastra") OR
  // when it is the curator's own English word for a concept ("Toxicology").
  // The earlier rule demanded the marker, which silently discarded every single
  // English word: "Toxicology" never reached case #4, and no English gloss ever
  // reached case #2 — exactly the material bge-small can actually use. What
  // makes a word generic is GENERIC_ALIASES and BARE_PROSE, never Englishness.
  return !BARE_PROSE.has(f);
}

/** Sanskrit markers, so a single Sanskrit word reads as a concept. */
const SANSSRIT_MARKERS = [
  'chikitsa', 'tantra', 'samhita', 'nighantu', 'kalpana', 'dravyaguna',
  'shastra', 'sangraha', 'hridaya', 'prakasha', 'nidana', 'vidhana',
  'bhaishajya', 'kashaya', 'ghrita', 'taila', 'vati', 'guti', 'veda', 'rasa',
  'gaja', 'hasti', 'pashu', 'ashva', 'visha', 'agada', 'rasayana', 'yurveda',
];

/**
 * Expand a question with the glossary concepts it mentions.
 *
 * This is instruction 1 of the curator's own Tech Guide, verbatim:
 *
 *   "Query Expansion: Map user queries against 'Primary Term / Text' and
 *    'Linked Texts, Synonyms & Spellings' to expand searches across classical
 *    synonyms and sister treatises."
 *
 * WHY IT IS THE FIX AND NOT A NICETY — measured, on the flagged cases:
 *
 *   #2 "Matanaga Lila … Elephant Lore of the Hindus"
 *        F6EZZAGI "Matanaga Lila Of Nilakantha…"   cosine 0.749  rank 1
 *        Y2QX56TV "Matangaliilaa"                   cosine 0.356  rank 679
 *      One work, two romanisations, and the cosine never bridges them. The
 *      glossary entry for it is GOAL-073 Matanga Lila, whose aliases are
 *      Matangalila, Matalila, Gajashastra, Gajachikitsa — and whose
 *      english_gloss is "elephant lore; elephant medicine".
 *
 *      NOTE, because it is a recorded measurement and not a guess: the earlier
 *      version of this comment claimed GOAL-015 carried "Elephant Ayurveda" and
 *      "Pashu Ayurveda" and that appending them was the bridge. It did not — v03
 *      has no such aliases, and the expansion added NOTHING for this question,
 *      because the compound "Matanga Lila" was matched word-for-word and the
 *      corpus spells the work "Matanaga". The real fix was matching the compound
 *      token-by-token by skeleton ("matanga"→"mtng", "matanaga"→"mtng") and
 *      treating the curator's English gloss as expansion material. Both are in
 *      translit.mjs and below; the cosine was never the problem.
 *
 *   #4 "vrischika visha … keraliya visha chikitsa"
 *        8BXKZJUR "Principles and practice of Visha Chikitsa in Agada Tantra"
 *                                                        cosine 0.403  rank 117
 *      Outside the top 24, so no re-rank can reach it. Expansion pulls it in.
 *
 * The expansion is APPENDED, never substituted: the original spelling is what
 * the embedding model was trained on, and replacing it loses the reader's own
 * words. Rare aliases first — a concept in 5 records says more than one in
 * 1,300, and appending 1,300-record concepts' synonyms would dilute the
 * question rather than sharpen it.
 *
 * AND WHY IT IS BOUNDED: the first version appended every alias of every
 * matched entry, and the measurement was 0 of 4 — it broke the one case that
 * had been passing. "Medicine" in a question is not a concept, and appending
 * eleven synonyms to a nine-word question leaves the model with no signal
 * about which one mattered.
 */
/**
 * Which form to spend the entry's slots on, lowest first.
 *
 * The curator's English gloss leads, then English aliases, then the Sanskrit.
 * The elephant case is the reason this order exists: within GOAL-049
 * Hastyayurveda, "Elephant Ayurveda" retrieves and "Gajashastra" does not, and
 * with a per-entry cap the order decides which forms get used at all.
 */
function formRank(form, entry) {
  const f = fold(form);
  const glosses = String(entry.english_gloss || '')
    .split(';')
    .map((s) => fold(s.trim()));
  if (glosses.includes(f)) return 0;
  if (isEnglish(form)) return 1;
  return 2;
}

export function expandQuery(question, { maxPerEntry = 4, maxTotal = 6 } = {}) {
  const base = String(question || '').trim();
  if (!base) return { text: base, used: [] };

  const allHits = conceptsIn({ t: base, b: base });
  // Only a concept matched by its NAME or by a COMPOUND alias may expand.
  // A bare single-word alias match — "Chikitsa" pulling in all of GOAL-064
  // Kriya — is a generic concept the question did not ask about, and on case #4
  // it is precisely what diluted the toxicology family with "Therapeutic
  // Action" and "Physiological Function".
  const hits = allHits.filter((h) => h.shape !== 'alias');
  if (!hits.length) return { text: base, used: allHits };

  // Rarest first, so the specific concepts lead the expansion.
  const ordered = hits.slice().sort(
    (a, b) => (CORPUS_FREQ?.weights?.[a.entry.id] ?? 99999) - (CORPUS_FREQ?.weights?.[b.entry.id] ?? 99999),
  );

  const foldedBase = fold(base);
  const added = [];
  for (const h of ordered) {
    const forms = [h.entry.term, ...(h.entry.aliases || [])];
    // The curator's English gloss is expansion material, and it is the most
    // valuable kind: bge-small is an English embedder, so "elephant lore" is the
    // bridge that "Gajashastra" can never be. GOAL-073 Matanga Lila has no
    // English alias at all — its gloss is the only English the entry carries.
    if (h.entry.english_gloss) {
      forms.push(
        ...String(h.entry.english_gloss)
          .split(';')
          .map((s) => s.trim())
          .filter(Boolean),
      );
    }
    const sorted = forms.slice().sort((a, b) => formRank(a, h.entry) - formRank(b, h.entry));
    let perEntry = 0;
    for (const form of sorted) {
      if (added.length >= maxTotal || perEntry >= maxPerEntry) break;
      if (!isSpecific(form)) continue;
      const f = fold(form);
      // Not if the question already carries this spelling or a variant of it:
      // appending "Gajashastra" to a question that already says "Gaja shastra"
      // adds nothing and costs prompt space.
      if (foldedBase.indexOf(f) > -1) continue;
      if (containsVariant(base, form, TERM_INDEX)) continue;
      if (added.some((a) => fold(a) === f)) continue;
      added.push(form);
      perEntry += 1;
    }
  }

  if (!added.length) return { text: base, used: hits };

  return { text: `${base}\n${added.join('; ')}`, used: hits, added };
}