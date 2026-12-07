/**
 * The curator's synonym glossary, as a query-expansion tool.
 *
 * Source: the Master Synonym & Cross-Reference Glossary the curator maintains and
 * sent as a Google-Sheets export — its own subtitle is "For RAG Query Expansion &
 * Metadata Tagging", which is precisely this. `scripts/build-glossary.mjs` regenerates
 * `glossary.json` from a new export; never edit the JSON by hand.
 *
 * Why it exists as a separate mechanism rather than more prompt engineering: the
 * collection's own titles use the diacritic and regional spellings — "Suśruta
 * Saṃhitā", "Mātaṅgalīlā", "Gajachikitsa" — while a reader types "Susruta",
 * "elephant", "snake-bite treatment". Cosine similarity reaches that gap only by
 * luck, and the measured failure was specific: the genuinely relevant record
 * ("Hastyāyurveda — a complete treatise on elephants") scored 0.629 while junk
 * scored 0.624. No threshold separates those two numbers; the word "elephant"
 * does, and the glossary is where "elephant" is mapped to "Gaja", "Hasti",
 * "Hastyayurveda" and "Elephant Ayurveda".
 *
 * Expansion runs BEFORE embedding, on both the question and the record's own text,
 * so the vector is built from the concept rather than the spelling.
 */

import glossaryData from './glossary.json';

export interface GlossaryEntry {
  id: string;
  category: string;
  term: string;
  aliases: string[];
  status: string;
}

export const GLOSSARY: GlossaryEntry[] = (glossaryData as { entries: GlossaryEntry[] }).entries;

/**
 * Fold a term for matching: lowercase, diacritics removed, punctuation to space.
 *
 * "Suśruta" → "susruta", "Mātaṅgalīlā" → "matangalila", "visha-chikitsa" →
 * "visha chikitsa". Sanskrit terms arrive in the collection in half a dozen
 * transliterations, and a match that only works for one of them is not a match.
 */
export function fold(term: string) {
  return String(term || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // combining marks
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Folded primary terms and aliases, indexed for lookup. Built once at module scope:
// 58 entries, so this is microseconds, not a per-request cost.
const FOLDED = GLOSSARY.map((e) => ({
  entry: e,
  keys: [e.term, ...e.aliases].map(fold).filter(Boolean),
}));

/** Every glossary entry whose term or any alias appears in the text. */
export function matchesIn(text: string) {
  const hay = ' ' + fold(text) + ' ';
  if (!hay.trim()) return [];
  const hits = [];
  for (const f of FOLDED) {
    // Word-boundary matching: "gaja" must not fire inside "gajendra" is arguable,
    // but "rasha" must not fire inside "rasashastra" — one is a concept, the other
    // a different one.
    for (const key of f.keys) {
      if (key.length >= 3 && hay.indexOf(' ' + key + ' ') > -1) {
        hits.push(f.entry);
        break;
      }
    }
  }
  return hits;
}

/**
 * Expand a text with the synonyms of every glossary entry it mentions.
 *
 * The expansion is appended, never substituted: the original spelling is what the
 * embedding model was trained on, and replacing it would lose the record's own
 * voice. Aliases are added so the concept is present alongside the spelling.
 *
 * Returns the expanded text, and the entries it used, so a caller can report what
 * it did.
 */
export function expand(text: string, maxPerEntry = 6) {
  const base = String(text || '').trim();
  if (!base) return { text: base, used: [] as GlossaryEntry[] };

  const hits = matchesIn(base);
  if (!hits.length) return { text: base, used: [] };

  const added = [];
  for (const e of hits) {
    const foldedBase = fold(base);
    const fresh = [e.term, ...e.aliases].filter((a) => {
      const f = fold(a);
      return f.length >= 3 && foldedBase.indexOf(f) === -1;
    });
    added.push(...fresh.slice(0, maxPerEntry));
  }

  const seen = new Set();
  const unique = added.filter((a) => {
    const f = fold(a);
    if (!f || seen.has(f)) return false;
    seen.add(f);
    return true;
  });

  return { text: base + '\n' + unique.join('; '), used: hits };
}

/** The glossary entry for a term, if the curator has one. */
export function lookup(term: string) {
  const f = fold(term);
  const hit = FOLDED.find((x) => x.keys.indexOf(f) > -1);
  return hit ? hit.entry : null;
}

export const GLOSSARY_COUNT = GLOSSARY.length;
/**
 * Sanskrit markers, by how they appear inside compounds.
 *
 * Used to tell which alias tokens are English words and which are transliterated
 * Sanskrit — a distinction that matters more than it should. Measured on the live
 * endpoint, for the elephant case: a concept query of the Sanskrit aliases alone
 * returns generic "Ayurveda" records at 0.77 with no elephant record in the top
 * six, while the English words from the same aliases return the right family
 * (0.769 "Ayurveda for Animals", 0.759 "Hastyayurveda"). The model is a
 * general-purpose English embedder: a Sanskrit compound carries almost no signal
 * to it, and worse, dilutes the English that does.
 */
const SANSKRIT_MARKERS = [
  'ayurveda', 'tantra', 'samhita', 'chikitsa', 'nighantu', 'kalpana', 'dravyaguna',
  'shastra', 'sangraha', 'hridaya', 'prakasha', 'nidana', 'vidhana', 'bhaishajya',
  'kashaya', 'ghrita', 'taila', 'vati', 'guti', 'veda', 'rasa',
];

/**
 * The English words inside a glossary entry's aliases, split into tokens.
 *
 * "Elephant Ayurveda" -> elephant; "Elephant Medicine" -> elephant, medicine;
 * "Gajachikitsa" -> nothing, it is a compound and carries no English word.
 *
 * A heuristic, not a classification: "nilakantha" and "pashu" survive it. A
 * curator-supplied English-gloss column would be exact rather than inferred,
 * which is worth asking for and not worth blocking on.
 */
export function englishKeywords(entries: GlossaryEntry[]): string[] {
  const out = new Set<string>();
  for (const e of entries) {
    for (const alias of e.aliases) {
      for (const token of alias.split(/[^A-Za-z]+/)) {
        const w = token.toLowerCase();
        if (w.length < 4) continue;
        if (SANSKRIT_MARKERS.some((m) => w.indexOf(m) > -1)) continue;
        out.add(w);
      }
    }
  }
  return [...out];
}
