# Corpus classification against the Master Synonym Glossary
Generated 2026-12-07 by `scripts/classify-corpus.mjs`,
from 12,505 records in the Zotero mirror against
58 Active glossary entries. Read `corpus-classification.csv` for the rows;
this file is the summary and the decisions still owed.
## Coverage
| | records | share |
| --- | --- | --- |
| classified (>=1 entry matched) | 4,997 | 40.0% |
| no glossary match | 7,508 | 60.0% |
| confidence: high | 2,017 | 16.1% |
| confidence: none | 7,508 | 60.0% |
| confidence: medium | 2,980 | 23.8% |
## By category
A record can carry more than one category, so these sum past the classified count.
| Category | Records |
| --- | --- |
| Clinical Concept | 2,031 |
| Medicinal Plant | 1,849 |
| Branch | 1,644 |
| Formulation | 793 |
| Classical Samhita | 604 |
| Classical Text | 85 |
| Rasashastra Text | 38 |
| Plant Science | 17 |
| Classical Manuscript | 15 |
| Veterinary Ayurveda | 15 |
## What the classifier cannot decide, and is left for the curator
1. **Whether a match is right.** A Sanskrit term in an abstract is often a passing
   reference to another work. The confidence column says where the term was found,
   not whether it belongs.
2. **Which entry wins.** A record about *Charaka Samhita* and *Kayachikitsa* is
   legitimately both. The CSV keeps every match rather than picking one.
3. **The unmatched share.** Either the glossary has no entry for them — which is
   the most useful finding here — or their subject is named in words no alias
   covers. Both need a curator, not a script. The next glossary version should be
   built from this column: 58 entries cover 40% of the corpus, so the larger
   half of the glossary is still unwritten.
## Alias collisions

43 alias(es) are claimed by more than one entry: brihat trayi (GOAL-001, GOAL-002), brihat trayi (GOAL-001, GOAL-003), ashtanga sangraha (GOAL-003, GOAL-004), brihat trayi (GOAL-001, GOAL-004), ashtanga hridayam (GOAL-003, GOAL-004), laghu trayi (GOAL-005, GOAL-006), laghu trayi (GOAL-005, GOAL-007), kayachikitsa (GOAL-001, GOAL-010), atreya tradition (GOAL-010, GOAL-011), kayachikitsa (GOAL-001, GOAL-011), hastyayurveda (GOAL-015, GOAL-016), hastyayurveda (GOAL-015, GOAL-016), matanga lila (GOAL-015, GOAL-016), gajashastra (GOAL-015, GOAL-016), gajachikitsa (GOAL-015, GOAL-016), pashu ayurveda (GOAL-015, GOAL-016), pashu ayurveda (GOAL-015, GOAL-017), ashva chikitsa (GOAL-017, GOAL-018), shalihotra (GOAL-017, GOAL-018), ashvayurveda (GOAL-017, GOAL-018), pashu ayurveda (GOAL-015, GOAL-018), kayachikitsa (GOAL-001, GOAL-022), internal medicine (GOAL-001, GOAL-022), dravyaguna (GOAL-007, GOAL-024), dravyaguna (GOAL-007, GOAL-024), bhaishajya kalpana (GOAL-006, GOAL-025), ayurvedic pharmaceutics (GOAL-006, GOAL-025), rasashastra (GOAL-020, GOAL-026), iatrochemistry (GOAL-020, GOAL-026), shalya tantra (GOAL-002, GOAL-027), ayurvedic surgery (GOAL-002, GOAL-027), shalakya tantra (GOAL-002, GOAL-028), kaumarabhritya (GOAL-009, GOAL-029), pashu ayurveda (GOAL-015, GOAL-033), gajashastra (GOAL-015, GOAL-033), ashvayurveda (GOAL-017, GOAL-033), medhya rasayana (GOAL-038, GOAL-039), amalaki (GOAL-037, GOAL-049), maricha (GOAL-046, GOAL-050), pippali (GOAL-045, GOAL-050), rasayana (GOAL-052, GOAL-056), rasayana (GOAL-052, GOAL-056), medhya rasayana (GOAL-038, GOAL-056). The first entry in file order wins; a curator should pick.

## How this is used going forward
- **RAG query expansion**: the glossary already widens retrieval in `/api/ask`.
- **Coverage**: this table is the first account of which of the 11,399 records the
  glossary reaches and which it does not, which is what the next glossary version
  should be built from.
- **Metadata tagging**: the Categories column is a taxonomy in embryo — one a
  curator can correct into the classification the archive has been missing.
