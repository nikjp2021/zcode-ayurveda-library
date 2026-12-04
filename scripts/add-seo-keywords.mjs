/**
 * Add SEO keywords to the curated articles (GOAL Editorial Governance 5.3).
 *
 *   node scripts/add-seo-keywords.mjs
 *
 * 5.3 requires Monthly Highlights to carry "a concise summary, SEO keywords, and
 * a topic-matched visual". Summary and impact existed; keywords did not.
 *
 * These are cross-vocabulary on purpose — Sanskrit, practitioner and scientific
 * terms for the same idea — because bridging those vocabularies is what the
 * library's semantic search is for, and a record whose keywords only use one
 * register is a record that search cannot bridge.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const KEYWORDS = {
  'jaiswal-2017': [
    'Ayurveda history', 'doctrinal principles', 'samhita', 'dosha',
    'traditional medicine', 'cross-system comparison',
  ],
  'joshi-2018': [
    'Bower Manuscript', 'Naavaneetakam', 'manuscript studies',
    'Sanskrit medical texts', 'archival medicine', 'historical prescriptions',
  ],
  'dave-2024': [
    'Sushruta', 'Susrutasmhita', 'history of surgery', 'reconstructive surgery',
    'anatomical traditions', 'plastic surgery history',
  ],
  'zysk-2026': [
    'history of anatomical dissection', 'Susrutasmhita', 'manuscript philology',
    'Astangasamgraha', 'medieval Salerno', 'translational history',
  ],
  'vasseur-2025': [
    'Ayurveda medical ethics', 'four principles of medical ethics', 'bioethics',
    'comparative ethics', 'clinical foundations', 'professional conduct',
  ],
  'chattopadhyay-2022': [
    'Ayurveda type 2 diabetes', 'systematic review', 'meta-analysis',
    'glycemic control', 'Ayurvedic medicine efficacy', 'clinical outcomes',
  ],
  'tiemtad-2026': [
    'cognitive function', 'network meta-analysis', 'Bacopa monnieri',
    'Ginkgo biloba', 'nootropic herbs', 'randomized trials',
  ],
  'jeitler-2021': [
    'irritable bowel syndrome', 'Ayurvedic nutrition', 'low-FODMAP',
    'randomized controlled trial', 'comparative therapy', 'gastrointestinal outcomes',
  ],
  'kessler-2022': [
    'knee osteoarthritis', 'Ayurveda randomized trial', 'pain and mobility',
    'adjunctive therapy', 'musculoskeletal outcomes', 'secondary analysis',
  ],
  'furst-2011': [
    'rheumatoid arthritis', 'double-blind trial', 'methotrexate comparison',
    'Ayurvedic formulations', 'standing pain scores', 'disease-modifying outcomes',
  ],
  'fauzi-2013': [
    'chemogenomics', 'Ayurvedic formulations', 'network pharmacology',
    'molecular targets', 'in silico screening', 'traditional medicine systems',
  ],
  'yalamanchili-2017': [
    'phytochemical inhibitors', 'botulinum neurotoxin', 'Ayurvedic literature mining',
    'molecular docking', 'drug discovery', 'natural products',
  ],
  'gilca-2015': [
    'Rasa pharmacology', 'taste pharmacology', 'Ayurveda six tastes',
    'quantitative validation', 'translational pharmacology', 'experimental modelling',
  ],
  'tiwari-2017': [
    'Prakriti', 'machine learning', 'phenotypic traits',
    'Ayurveda constitution', 'tridosha stratification', 'personalised medicine',
  ],
  'lankasena-2024': [
    'deep learning', 'medicinal plant identification', 'convolutional neural network',
    'botanical authentication', 'misidentification error', 'computer vision in botany',
  ],
  'chattopadhyay-2023': [
    'clinical guideline', 'NICE GRADE AGREE II', 'type 2 diabetes care',
    'evidence grading', 'Ayurvedic guidelines', 'methodological appraisal',
  ],
  'sindhu-2026': [
    'real-world evidence', 'electronic medical records', 'chronic conditions',
    'outcome registries', 'observational outcomes', 'integrative care data',
  ],
  'shere-wolfe-2023': [
    'chronic postinfectious symptoms', 'Ayurvedic diet', 'mind-body practice',
    'pilot study', 'post-viral fatigue', 'lifestyle intervention',
  ],
  'thottapillil-2021': [
    'Ayurveda-Biology platform', 'integrative diabetes management', 'systems biology',
    'mechanistic frameworks', 'translational research', 'precision Ayurveda',
  ],
  'egwumba-2026': [
    'UK Ayurvedic practitioners', 'non-communicable disease', 'qualitative research',
    'health system integration', 'practitioner perspectives', 'complementary care policy',
  ],
  'desai-2026': [
    'supportive oncology', 'integrative oncology', 'integrative yoga',
    'cancer survivors', 'lifestyle programme', 'quality of life outcomes',
  ],
  'rao-2025': [
    'polycystic ovary syndrome', 'weight management', 'Delphi consensus',
    'Ayurvedic diet', 'integrative yoga programme', // Deliberately double-quoted: the value contains an apostrophe.
    "women’s health research",
  ],
  'santhosh-2025': [
    'psychotropic metabolic syndrome', 'severe mental disorders', 'prospective pilot study',
    'yoga intervention', 'metabolic outcomes', 'psychiatry integration',
  ],
};

function main() {
  const file = path.join(ROOT, 'src', 'data', 'articles.ts');
  let source = readFileSync(file, 'utf8');

  // A record ends at its `institution` field, so that is the anchor.
  const records = source.split("\n  {,\n".replace('{,', '{'));
  if (records.length < 2) {
    // Astro/TS prints records one per line-pair; fall back to the known shape.
    var lines = source.split('\n');
  }

  let added = 0;
  for (const [id, keywords] of Object.entries(KEYWORDS)) {
    const start = source.indexOf(`id: '${id}',`);
    if (start === -1) {
      console.error(`  MISS ${id}: record not found`);
      continue;
    }
    // The record's terminating `institution` line.
    const institutionAt = source.indexOf('institution:', start);
    if (institutionAt === -1) {
      console.error(`  MISS ${id}: no institution field`);
      continue;
    }
    const lineEnd = source.indexOf('\n', institutionAt);

    const block =
      `\n    // Governance 5.3 — searchable concepts, in all three registers so that` +
      `\n    // semantic discovery can bridge them.` +
      `\n    seoKeywords: [${keywords.map((k) => `'${k}'`).join(', ')}],`;

    source = source.slice(0, lineEnd) + block + source.slice(lineEnd);
    added++;
  }

  writeFileSync(file, source);
  console.log(`added seoKeywords to ${added} of ${Object.keys(KEYWORDS).length} records`);
}

main();