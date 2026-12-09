# GOAL Master Glossary — the curator's own spec for the tech team

**Source:** the curator's Google-Sheets export, `02-GOAL_Master_Synonym_Glossary.zip`
(tabs: `Master Glossary`, `Summary & Tech Guide`).
Extracted locally by `scripts/parse-glossary-html.mjs`; nothing in this file is
my invention — it is the curator's instruction, parsed into text so it can be
built against instead of remembered.

**Why this file exists:** the glossary was handed over, parsed into
`glossary.json`, and given a module — and then a session of editing reverted the
endpoint that used it. The instruction was there the whole time and was not
wired in. This is the instruction, in the repo, next to the code that must obey it.

---

## The four instructions, verbatim from the Tech Guide tab

> **1. Query Expansion:** Map user queries against 'Primary Term / Text' and
> 'Linked Texts, Synonyms & Spellings' to expand searches across classical
> synonyms and sister treatises.
>
> **2. Metadata Enrichment:** Prepend matching Category and Linked Terms to
> document chunks before generating embeddings.
>
> **3. Diacritic Normalization:** Normalize IAST diacritics (e.g., ā -> a,
> ś/ṣ -> s, ṅ/ñ/ṇ -> n) at both indexing and query time.
>
> **4. Curator Expansion:** New terms can be appended directly to rows 63+ on
> the 'Master Glossary' tab using the built-in Category dropdown.

### What each instruction means for the code

| # | Instruction | Consequence |
|---|---|---|
| 1 | Expand the query against **both** the primary term and the alias list | `matchesIn()`/`expand()` must run on the question before it is embedded, and the *same* fold on the record text |
| 2 | Prepend the **Category** to chunks before embedding | the category ("Veterinary Ayurveda", "Branch") is a first-class concept, not a tag to display — it belongs in the embedded text |
| 3 | ś/ṣ → **s**, not sh; ā→a; ṅ/ñ/ṇ→n | a correction to the fold. The sibilants fold to plain `s`. A fold that maps ś→sh does **not** obey this instruction |
| 4 | Rows 63+ are the curator's to extend | `scripts/build-glossary.mjs` regenerates from the export; the JSON is never hand-edited |

## Coverage

58 Active terms, 281 alias variants:

| Category | Terms | Variants |
|---|---|---|
| Branch | 12 | 57 |
| Classical Manuscript | 1 | 4 |
| Classical Samhita | 7 | 37 |
| Classical Text | 6 | 21 |
| Clinical Concept | 6 | 31 |
| Formulation | 4 | 18 |
| Medicinal Plant | 15 | 70 |
| Plant Science | 1 | 6 |
| Rasashastra Text | 2 | 9 |
| Veterinary Ayurveda | 4 | 28 |

## The entries that answer the curator's four flagged cases

This is the part that matters most. The glossary already contains the concept
behind each flagged case, which means the fix is *wiring*, not inventing.

| Case | Concept | Glossary entry | The alias that carries it |
|---|---|---|---|
| #2 Elephant Lore of the Hindus | Matanga Lila | **GOAL-015** Veterinary Ayurveda | `Mātaṅgalīlā, Nilakantha, Hastyayurveda, Gajashastra, Gajachikitsa, Elephant Ayurveda, Pashu Ayurveda` |
| #2 (same record, sister entry) | Hastyayurveda | **GOAL-016** Veterinary Ayurveda | `Hastyāyurveda, Palakapya, Matanga Lila, Gajashastra, Gajachikitsa, Elephant Medicine, Pashu Ayurveda` |
| #3 Susruta and Wise | Sushruta Samhita | **GOAL-002** Classical Samhita | `Suśruta Saṃhitā, Sushrut Samhita, Brihat Trayi, Shalya Tantra, Shalakya Tantra, Ayurvedic Surgery` |
| #4 vrischika visha chikitsa | Agada Tantra | **GOAL-031** Branch | `Agadatantra, **Visha Chikitsa**, **Ayurvedic Toxicology**` |

### And the entry that caused the #4 failure

**GOAL-022** Branch `Kayachikitsa` — aliases: `Kāyacikitsā, Internal Medicine,
General Medicine, **Chikitsa**`.

"Chikitsa" alone, appearing in a **Branch** entry meaning *internal medicine*,
is the generic term the retrieval latched onto. The compound "visha chikitsa"
belongs to GOAL-031 and means *toxicology*. Two entries, one shared word, two
different subjects — and the shared word is the common one.

**This is the whole of defect B, visible in the curator's own data:** the fix is
not a better embedding, it is matching the compound as a unit before its parts,
exactly as instruction 1 says ("expand searches across classical synonyms").

## Alias collisions the curator must resolve

43 aliases are claimed by more than one entry (`matanga lila` → GOAL-015 and
GOAL-016; `kayachikitsa` → GOAL-001, GOAL-010, GOAL-011 and GOAL-022; `pashu
ayurveda` → GOAL-015, GOAL-017, GOAL-018 and GOAL-033). `scripts/classify-corpus.mjs`
resolves them by first-in-file-order; the curated list in
`docs/curation/corpus-classification.md` has the full set. The collisions are
mostly *correct* — a term can belong to several concepts — but they mean an
alias match alone is not a classification, which is why R3 scores a compound
match above the sum of its parts rather than treating all hits as equal.