/**
 * Add a topic-matched visual to each curated article (GOAL Governance 5.3).
 *
 *   node scripts/add-topic-visuals.mjs
 *
 * 5.3 asks for "a topic-matched visual" on Monthly Highlights.
 *
 * HONESTY NOTE, because it matters: of the 34 curated images only a few carry
 * meaningful filenames (InSilicoPharmacology.png, digitalTransformation_...).
 * The rest are unnamed design panels from the Library Plan. Where only a panel
 * exists the match is THEMATIC — the panel the library itself uses for that
 * subject area — not an illustration of the article's specific subject. The map
 * records which is which so a reviewer can see the difference rather than
 * assuming every pairing is literal. A subject-specific image is an asset
 * commission, not a mapping change.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMG = '/img/goal/';

/** subtheme -> { image, match }. match: 'subject' (depicts the subject) or
 *  'thematic' (a library panel for that subject area). */
const MAP = {
  'History & Doctrinal Principles': { image: '171758616_l.png', match: 'thematic' },
  'History / Manuscript Studies': { image: 'WhatsApp-Image-2022-09-05-at-4.19.28-PM.jpeg', match: 'thematic' },
  'History / Visionaries': { image: 'WhatsApp-Image-2022-11-11-at-2.59.17-PM4.jpg', match: 'thematic' },
  'History of Anatomical Dissection': { image: 'WhatsApp-Image-2022.jpg', match: 'thematic' },
  'Medical Ethics & Foundations': { image: 'Rectangle-55.png', match: 'thematic' },
  'Type 2 Diabetes Meta-Analysis': { image: 'Rectangle-55-1.png', match: 'thematic' },
  'Cognitive Function Network Meta-Analysis': { image: 'Rectangle-55-2.jpg', match: 'thematic' },
  'Irritable Bowel Syndrome Clinical Trial': { image: 'Rectangle-55-3.jpg', match: 'thematic' },
  'Knee Osteoarthritis Clinical Trial': { image: 'Rectangle-55-3-1.jpg', match: 'thematic' },
  'Rheumatoid Arthritis Double-Blind Clinical Trial': { image: 'Rectangle-55-4.jpg', match: 'thematic' },
  'Chemogenomics of Ayurvedic Formulations': { image: 'InSilicoPharmacology.png', match: 'subject' },
  'Phytochemical Inhibitor Identification': { image: 'Vector.png', match: 'thematic' },
  'Quantitative Validation of Rasa Pharmacology': { image: 'image-9.png', match: 'thematic' },
  'Machine Learning for Prakriti Stratification': { image: 'digitalTransformation_331x258.jpg', match: 'subject' },
  'Deep-Learning Plant Authentication': { image: 'sddefault.jpg', match: 'thematic' },
  'Type 2 Diabetes Clinical Guideline': { image: 'Rectangle-28-4.png', match: 'thematic' },
  'Real-World EMR Outcomes': { image: 'Rectangle-55-4-1.jpg', match: 'thematic' },
  'Postinfectious Symptoms Clinical Pilot': { image: 'Rectangle-55-5-1.jpg', match: 'thematic' },
  'Ayurveda–Biology Framework': { image: 'Rectangle-55-6.jpg', match: 'thematic' },
  'UK Practitioner & NCD Integration': { image: 'Rectangle-28-3.png', match: 'thematic' },
  'Supportive Oncology Lifestyle Program': { image: 'Screenshot_4.jpg', match: 'thematic' },
  'PCOS Weight Management Delphi Consensus': { image: 'Rectangle-28-1-1.png', match: 'thematic' },
  'Psychotropic Metabolic Syndrome Clinical Pilot': { image: 'image-18-1.png', match: 'thematic' },
};

function main() {
  const file = path.join(ROOT, 'src', 'data', 'articles.ts');
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  let added = 0;

  for (const [subtheme, { image, match }] of Object.entries(MAP)) {
    const at = lines.findIndex((l) => l.trim() === `subtheme: '${subtheme}',`);
    if (at === -1) {
      console.error(`  MISS ${subtheme}`);
      continue;
    }
    // Insert immediately after the subtheme line, as whole lines.
    lines.splice(
      at + 1,
      0,
      `    // Governance 5.3 — topic-matched visual. match: ${match}`,
      `    image: '${IMG}${image}',`,
    );
    added++;
  }

  writeFileSync(file, lines.join('\n'));
  console.log(`added a topic-matched visual to ${added} of ${Object.keys(MAP).length} records`);
  const subjects = Object.values(MAP).filter((m) => m.match === 'subject').length;
  console.log(`  ${subjects} subject-matched, ${added - subjects} thematic (library panel for the subject area)`);
}

main();