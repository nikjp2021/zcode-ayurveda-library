// Curated article data extracted verbatim from
// Project-Docs/Existing-Docs/01-GOAL_Editorial_Governance_V2.md
// Each record carries the full citation, impact statement and (where given) institution,
// exactly as documented. These are the real curated selections — not generated samples.

// The drafted "what this record found" blocks, keyed by article id.
// Written by scripts/goal-draft.mjs; reviewed by an editor in /admin.
type Findings = Record<string, { text: string; grounded?: string; key?: string; reviewed?: boolean }>;
import findingsRaw from "./findings.json";
const findingsData = findingsRaw as Findings;

export interface Article {
  id: string;
  pillar: PillarKey;
  subtheme: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi: string | null;
  url: string;
  summary: string;
  impact: string;
  institution: string | null;
  /**
   * The Zotero key of the same record in the synced collection — the join key to
   * the vector store, so a card's ASK AI button can pin this exact record.
   * Mapped from DOI (falling back to title) against public/data/search-docs.json.
   */
  zoteroKey?: string;
  /** AI-drafted "what this record found" block, until an editor reviews it. */
  findings?: string;
  /** True once an editor has reviewed the draft, by editing or by ticking. */
  reviewed?: boolean;
  // Governance 5.3 — searchable concepts, in all three registers so that
  // semantic discovery can bridge them.
  seoKeywords: string[];
  // Governance 5.3 — topic-matched visual. See scripts/add-topic-visuals.mjs
  // for which pairings are subject-matched and which are thematic.
  image: string;
}

export type PillarKey = 'explore' | 'evidence' | 'innovation' | 'integration';

export const PILLARS: Record<PillarKey, {
  name: string;
  short: string;
  route: string;
  role: string;
  description: string;
  image: string;
}> = {
  explore: {
    name: 'Explore Ayurveda',
    short: 'Explore',
    route: '/explore-ayurveda/',
    role: 'Foundational & Historical Knowledge',
    description:
      'Anchors foundational concepts, classical treatises, samhitas, verses, and historical works, linking readers to curated starting collections and archival translations.',
    image: '/api/assets/goal/171758616_l.png',
  },
  evidence: {
    name: 'Connect Evidence',
    short: 'Evidence',
    route: '/connect/',
    role: 'Clinical & Human Outcomes',
    description:
      'Centers clinical and evidence-based literature — including clinical trials, observational studies, case series, and human- or patient-focused research — organized into accessible starting collections.',
    image: '/api/assets/goal/Rectangle-28-3.png',
  },
  innovation: {
    name: 'Drive Innovation',
    short: 'Innovation',
    route: '/innovation/',
    role: 'Computational, Mechanistic & Translational Science',
    description:
      'Brings together peer-reviewed studies and reviews on data-driven, digital, computational, and translational (Ayurceuticals) research, such as Prakriti, big data, digital health, virtual trials, and in silico pharmacology.',
    image: '/api/assets/goal/image-18-1.png',
  },
  integration: {
    name: 'Promote Integration',
    short: 'Integration',
    route: '/promote/',
    role: 'Health Systems, Policy & Real-World Practice',
    description:
      'Gathers literature and reference materials on chronic disease context, quality and safety, regulation, policy, and healthcare integration.',
    image: '/api/assets/goal/Rectangle-28-1-1.png',
  },
};

export const SOURCE_CATEGORIES = [
  { key: 'classical', name: 'Classical Texts', pillar: 'Explore Ayurveda' },
  { key: 'clinical', name: 'Clinical Studies', pillar: 'Connect Evidence' },
  { key: 'research', name: 'Research Papers & Scholarly Literature', pillar: 'Drive Innovation / Promote Integration' },
  { key: 'media', name: 'Media, Books & Reference Resources', pillar: 'Across collections' },
] as const;

const CURATED: Article[] = [
  // ── Explore Ayurveda ──────────────────────────────────────────────
  {
    id: 'jaiswal-2017',
    pillar: 'explore',
    subtheme: 'History & Doctrinal Principles',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/171758616_l.png',
    title: 'A glimpse of Ayurveda – The forgotten history and principles of Indian traditional medicine',
    authors: 'Jaiswal & Williams',
    year: 2017,
    journal: 'Journal of Traditional and Complementary Medicine',
    doi: '10.1016/j.jtcme.2016.02.002',
    url: 'https://doi.org/10.1016/j.jtcme.2016.02.002',
    zoteroKey: 'UU9LIXAL',
    summary:
      'Foundational narrative review surveying the historical lineage, core theoretical principles, and doctrinal concepts of Ayurveda as a traditional system of medicine. Summarizes foundational principles of Ayurveda and highlights how differences in theoretical doctrines across traditions affect cross-system understanding and natural-product research.',
    impact:
      'Offers students, researchers, and readers a clear conceptual anchor for exploring classical principles and comparing traditional medical systems.',
    institution: null,
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Ayurveda history', 'doctrinal principles', 'samhita', 'dosha', 'traditional medicine', 'cross-system comparison'],
  },
  {
    id: 'joshi-2018',
    pillar: 'explore',
    subtheme: 'History / Manuscript Studies',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/WhatsApp-Image-2022-09-05-at-4.19.28-PM.jpeg',
    title: 'Exclusivity of the Bower Manuscript — Naavaneetakam',
    authors: 'Joshi',
    year: 2018,
    journal: 'Annals Ayurvedic Med',
    doi: null,
    url: 'https://www.bibliomed.org/mnsfulltext/70/70-1535602892.pdf?1663740785',
    zoteroKey: 'NM7EF8FK',
    summary:
      'Manuscript and textual review examining Naavaneetakam within the Bower Manuscript, a birch-bark medical compendium dating to around the fourth to sixth century CE. Documents distinctive therapeutic prescriptions, atypical disease etiologies, and unfamiliar disease names preserved in the manuscript compendium.',
    impact:
      'Expands textual scholarship beyond standard Samhitas and identifies historical leads that can inform structured applied research.',
    institution: null,
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Bower Manuscript', 'Naavaneetakam', 'manuscript studies', 'Sanskrit medical texts', 'archival medicine', 'historical prescriptions'],
  },
  {
    id: 'dave-2024',
    pillar: 'explore',
    subtheme: 'History / Visionaries',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/WhatsApp-Image-2022-11-11-at-2.59.17-PM4.jpg',
    title: 'Sushruta: The Father of Indian Surgical History',
    authors: 'Dave et al.',
    year: 2024,
    journal: 'Plastic and Reconstructive Surgery Global Open',
    doi: '10.1097/GOX.0000000000005715',
    url: 'https://doi.org/10.1097/GOX.0000000000005715',
    zoteroKey: 'HTSTBYCT',
    summary:
      'Historical surgical review examining Sushruta and the Suśrutasaṃhitā across anatomical, pathological, and reconstructive/plastic surgical principles. Highlights early surgical techniques, emphasis on cleanliness and cadaver dissection, and reconstructive procedures documented in the classical surgical tradition.',
    impact: 'Connects ancient surgical history with modern plastic and reconstructive surgery scholarship.',
    institution: null,
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Sushruta', 'Susrutasmhita', 'history of surgery', 'reconstructive surgery', 'anatomical traditions', 'plastic surgery history'],
  },
  {
    id: 'zysk-2026',
    pillar: 'explore',
    subtheme: 'History of Anatomical Dissection',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/WhatsApp-Image-2022.jpg',
    title: 'Ayurvedic Dissection: Tracing its South Asian and Westward Journey',
    authors: 'Zysk',
    year: 2026,
    journal: 'History of Science in South Asia',
    doi: '10.18732/hssa132',
    url: 'https://doi.org/10.18732/hssa132',
    zoteroKey: 'LJQ43YY8',
    summary:
      'Philological and historical textual study tracing the Suśrutasaṃhitā human dissection passage across Nepalese manuscripts, the Aṣṭāṅgasaṃgraha, vulgate editions, and twelfth-century Salernitan texts. Tracks textual and linguistic shifts across South Asian recensions and examines how gentle dissection methods may have reached medieval Salerno via Arabic translations from Baghdad.',
    impact:
      'Demonstrates rigorous manuscript philology and cross-regional medical history tracing South Asian contributions into European medical literature.',
    institution: null,
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['history of anatomical dissection', 'Susrutasmhita', 'manuscript philology', 'Astangasamgraha', 'medieval Salerno', 'translational history'],
  },
  {
    id: 'vasseur-2025',
    pillar: 'explore',
    subtheme: 'Medical Ethics & Foundations',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55.png',
    title: 'The Āyurveda and the Four Principles of Medical Ethics',
    authors: 'Vasseur & Cohen',
    year: 2025,
    journal: 'Religions',
    doi: '10.3390/rel16070847',
    url: 'https://doi.org/10.3390/rel16070847',
    zoteroKey: 'CNMGGZVA',
    summary:
      'Comparative bioethics analysis examining moral frameworks in Āyurveda alongside the four principles of Western biomedical ethics (beneficence, non-maleficence, autonomy, and justice) across conceptual and clinical domains. Identifies shared emphasis on beneficence and non-maleficence while contrasting how autonomy and justice are conceptualized across the two traditions.',
    impact:
      'Helps clinicians, educators, and integrative care teams navigate ethical decision-making across distinct cultural traditions by clarifying where biomedical principles align with or diverge from classical Āyurveda moral reasoning.',
    institution: null,
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Ayurveda medical ethics', 'four principles of medical ethics', 'bioethics', 'comparative ethics', 'clinical foundations', 'professional conduct'],
  },

  // ── Connect Evidence ──────────────────────────────────────────────
  {
    id: 'chattopadhyay-2022',
    pillar: 'evidence',
    subtheme: 'Type 2 Diabetes Meta-Analysis',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-1.png',
    title:
      'Effectiveness and Safety of Ayurvedic Medicines in Type 2 Diabetes Mellitus Management: A Systematic Review and Meta-Analysis',
    authors: 'Chattopadhyay et al.',
    year: 2022,
    journal: 'Frontiers in Pharmacology',
    doi: '10.3389/fphar.2022.821810',
    url: 'https://doi.org/10.3389/fphar.2022.821810',
    zoteroKey: '45AGRNJM',
    summary:
      'Large-scale systematic review and meta-analysis synthesizing 199 clinical trials encompassing 21,191 participants with Type 2 Diabetes mellitus. Reports statistically significant reductions in HbA1c and fasting blood glucose associated with Ayurvedic medicine interventions.',
    impact: 'Provides high-scale quantitative evidence on glycemic control for a major global chronic metabolic condition.',
    institution: 'University of Nottingham / UK',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Ayurveda type 2 diabetes', 'systematic review', 'meta-analysis', 'glycemic control', 'Ayurvedic medicine efficacy', 'clinical outcomes'],
  },
  {
    id: 'tiemtad-2026',
    pillar: 'evidence',
    subtheme: 'Cognitive Function Network Meta-Analysis',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-2.jpg',
    title: 'Comparative effects of Bacopa monnieri and Ginkgo biloba on cognitive functions: A systematic review and network meta-analysis',
    authors: 'Tiemtad et al.',
    year: 2026,
    journal: 'Phytomedicine',
    doi: '10.1016/j.phymed.2026.157915',
    url: 'https://doi.org/10.1016/j.phymed.2026.157915',
    zoteroKey: 'S6228Z2F',
    summary:
      'Systematic review and network meta-analysis of 29 clinical trials involving 2,107 adult participants comparing Bacopa monnieri (Brahmi) and Ginkgo biloba. Finds high-dose Bacopa monnieri outperforms Ginkgo biloba and placebo for working and short-term memory outcomes.',
    impact: 'Helps clarify comparative efficacy and dosage distinctions for memory-related botanical interventions.',
    institution: 'Naresuan University / Thailand',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['cognitive function', 'network meta-analysis', 'Bacopa monnieri', 'Ginkgo biloba', 'nootropic herbs', 'randomized trials'],
  },
  {
    id: 'jeitler-2021',
    pillar: 'evidence',
    subtheme: 'Irritable Bowel Syndrome Clinical Trial',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-3.jpg',
    title:
      'Ayurvedic vs. Conventional Nutritional Therapy Including Low-FODMAP Diet for Patients With Irritable Bowel Syndrome — A Randomized Controlled Trial',
    authors: 'Jeitler et al.',
    year: 2021,
    journal: 'Frontiers in Medicine',
    doi: '10.3389/fmed.2021.622029',
    url: 'https://doi.org/10.3389/fmed.2021.622029',
    zoteroKey: '9JJFRU95',
    summary:
      'Randomized controlled clinical trial (69 participants analyzed across Ayurvedic [n = 35] and conventional [n = 34] nutritional therapy arms) comparing Ayurvedic nutritional therapy against conventional nutritional therapy including the Low-FODMAP diet in patients with Irritable Bowel Syndrome. Demonstrates a statistically significant advantage for Ayurvedic nutritional therapy over the Low-FODMAP comparator (p = 0.035).',
    impact: 'Supports dietary-based integrative care strategies for managing functional gastrointestinal symptoms.',
    institution: 'Charité – Universitätsmedizin Berlin / Germany',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['irritable bowel syndrome', 'Ayurvedic nutrition', 'low-FODMAP', 'randomized controlled trial', 'comparative therapy', 'gastrointestinal outcomes'],
  },
  {
    id: 'kessler-2022',
    pillar: 'evidence',
    subtheme: 'Knee Osteoarthritis Clinical Trial',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-3-1.jpg',
    title: 'Ayurveda in Knee Osteoarthritis — Secondary Analyses of a Randomized Controlled Trial',
    authors: 'Kessler et al.',
    year: 2022,
    journal: 'Journal of Clinical Medicine',
    doi: '10.3390/jcm11113047',
    url: 'https://doi.org/10.3390/jcm11113047',
    zoteroKey: 'DPR85SJS',
    summary:
      'Randomized controlled clinical trial analysis of 151 participants evaluating whole-systems Ayurvedic care compared with conventional care in knee osteoarthritis. Shows significant reductions in knee osteoarthritis pain and disability with whole-systems Ayurvedic care relative to conventional care.',
    impact: 'Provides clinically relevant evidence for multi-component non-surgical management of chronic knee osteoarthritis.',
    institution: 'Charité – Universitätsmedizin Berlin / Germany',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['knee osteoarthritis', 'Ayurveda randomized trial', 'pain and mobility', 'adjunctive therapy', 'musculoskeletal outcomes', 'secondary analysis'],
  },
  {
    id: 'furst-2011',
    pillar: 'evidence',
    subtheme: 'Rheumatoid Arthritis Double-Blind Clinical Trial',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-4.jpg',
    title:
      'Double-Blind, Randomized, Controlled, Pilot Study Comparing Classic Ayurvedic Medicine, Methotrexate, and Their Combination in Rheumatoid Arthritis',
    authors: 'Furst et al.',
    year: 2011,
    journal: 'Journal of Clinical Rheumatology',
    doi: '10.1097/RHU.0b013e31821c0310',
    url: 'https://doi.org/10.1097/RHU.0b013e31821c0310',
    zoteroKey: 'BIXGKBNM',
    summary:
      'Double-blind, double-dummy randomized controlled clinical trial enrolling 63 participants (43 completing 24 weeks and 40 completing 36 weeks) comparing individualized classical Ayurveda against standard methotrexate and their combination in Rheumatoid Arthritis. Demonstrates comparable clinical efficacy across individualized classical Ayurveda, methotrexate, and combination therapy with fewer side effects reported in the Ayurvedic arm.',
    impact: 'Exemplifies rigorous blinded head-to-head clinical trial methodology in chronic inflammatory arthritis.',
    institution: 'UCLA & University of Washington / USA',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['rheumatoid arthritis', 'double-blind trial', 'methotrexate comparison', 'Ayurvedic formulations', 'standing pain scores', 'disease-modifying outcomes'],
  },

  // ── Drive Innovation ──────────────────────────────────────────────
  {
    id: 'fauzi-2013',
    pillar: 'innovation',
    subtheme: 'Chemogenomics of Ayurvedic Formulations',
    // Governance 5.3 — topic-matched visual. match: subject
    image: '/api/assets/goal/InSilicoPharmacology.png',
    title: 'Chemogenomics approaches to rationalizing the mode-of-action of traditional Chinese and Ayurvedic medicines',
    authors: 'Mohd Fauzi et al.',
    year: 2013,
    journal: 'Journal of Chemical Information and Modeling',
    doi: '10.1021/ci3005513',
    url: 'https://doi.org/10.1021/ci3005513',
    zoteroKey: '94H4QCDL',
    summary:
      'Cheminformatics and in silico target-prediction study mapping molecular modes of action across Ayurvedic formulations and classical remedies (~75+ citations). Connects Ayurvedic anticancer and metabolic compound classes to protein targets including steroid-5-alpha-reductase, P-glycoprotein efflux pumps, and glucose-regulating pathways.',
    impact: 'Provides a computational chemogenomics framework to rationalize multi-herb synergy and mechanism hypotheses.',
    institution: 'University of Cambridge / UK',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['chemogenomics', 'Ayurvedic formulations', 'network pharmacology', 'molecular targets', 'in silico screening', 'traditional medicine systems'],
  },
  {
    id: 'yalamanchili-2017',
    pillar: 'innovation',
    subtheme: 'Phytochemical Inhibitor Identification',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Vector.png',
    title: 'Utilizing Ayurvedic literature for the identification of novel phytochemical inhibitors of botulinum neurotoxin A',
    authors: 'Yalamanchili et al.',
    year: 2017,
    journal: 'Journal of Ethnopharmacology',
    doi: '10.1016/j.jep.2016.07.069',
    url: 'https://doi.org/10.1016/j.jep.2016.07.069',
    zoteroKey: 'RY3T6BNX',
    summary:
      'Literature-guided virtual and experimental screening of 570 constituent phytochemicals from 14 Ayurvedic plants targeting botulinum neurotoxin A light chain (~70+ citations). Identifies candidates including acoric acid and selected flavonoids/coumarins achieving 50–60% inhibition via ensemble molecular docking and in vitro HPLC protease assays.',
    impact:
      'Demonstrates how systematic mining of classical Ayurvedic formularies can uncover concrete bioactive phytochemical inhibitors and chemical scaffolds.',
    institution: 'University of Mississippi / USA',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['phytochemical inhibitors', 'botulinum neurotoxin', 'Ayurvedic literature mining', 'molecular docking', 'drug discovery', 'natural products'],
  },
  {
    id: 'gilca-2015',
    pillar: 'innovation',
    subtheme: 'Quantitative Validation of Rasa Pharmacology',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/image-9.png',
    title: 'Taste of medicinal plants: A potential tool in predicting ethnopharmacological activities?',
    authors: 'Gilca & Barbulescu',
    year: 2015,
    journal: 'Journal of Ethnopharmacology',
    doi: '10.1016/j.jep.2015.08.040',
    url: 'https://doi.org/10.1016/j.jep.2015.08.040',
    zoteroKey: '5TTJTAYE',
    summary:
      'Statistical mapping study evaluating Ayurvedic Rasa–Karman (taste–activity) relationships across 183 Ayurvedic medicinal plants and 121 pharmacological actions (~45+ citations). Identifies 109 statistically significant associations (p < 0.05) linking classical taste classifications to documented pharmacological activities.',
    impact: 'Establishes a quantitative statistical basis for using classical sensory/taste attributes to prioritize bioprospecting candidates.',
    institution: 'Carol Davila University / Romania',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Rasa pharmacology', 'taste pharmacology', 'Ayurveda six tastes', 'quantitative validation', 'translational pharmacology', 'experimental modelling'],
  },
  {
    id: 'tiwari-2017',
    pillar: 'innovation',
    subtheme: 'Machine Learning for Prakriti Stratification',
    // Governance 5.3 — topic-matched visual. match: subject
    image: '/api/assets/goal/digitalTransformation_331x258.jpg',
    title: 'Recapitulation of Ayurveda constitution types by machine learning of phenotypic traits',
    authors: 'Tiwari et al.',
    year: 2017,
    journal: 'PLoS ONE',
    doi: '10.1371/journal.pone.0185380',
    url: 'https://doi.org/10.1371/journal.pone.0185380',
    zoteroKey: 'GE8UGSRJ',
    summary:
      'Ayurgenomics and machine learning study analyzing phenotypic traits across extreme Prakriti constitution types (Vata, Pitta, Kapha; 147 healthy participants modeled with validation across a cohort screening 10,100 participants using clustering, Random Forests, and LASSO; ~55+ citations). Independently recapitulates the three classical Prakriti clusters from multidimensional physiological and behavioral traits with high classification performance.',
    impact: 'Provides a reproducible computational stratification approach for precision-medicine and endophenotype research.',
    institution: 'CSIR-IGIB & KEM Hospital / India',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Prakriti', 'machine learning', 'phenotypic traits', 'Ayurveda constitution', 'tridosha stratification', 'personalised medicine'],
  },
  {
    id: 'lankasena-2024',
    pillar: 'innovation',
    subtheme: 'Deep-Learning Plant Authentication',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/sddefault.jpg',
    title: 'Misidentifications in ayurvedic medicinal plants: Convolutional neural network (CNN) to overcome identification confusions',
    authors: 'Lankasena et al.',
    year: 2024,
    journal: 'Computers in Biology and Medicine',
    doi: '10.1016/j.compbiomed.2024.109349',
    url: 'https://doi.org/10.1016/j.compbiomed.2024.109349',
    zoteroKey: 'UDW3SRUV',
    summary:
      'Computer-vision study cataloging 1,358 medicinal flowering plants used in Ayurveda and training Convolutional Neural Networks (EfficientNet-B0) to distinguish confusable species. Achieves 96.16% validation accuracy in classifying morphologically similar medicinal plant species prone to misidentification.',
    impact: 'Delivers a scalable digital quality-control tool to reduce botanical misidentification and raw-material adulteration.',
    institution: 'University of Sri Jayewardenepura / Sri Lanka',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['deep learning', 'medicinal plant identification', 'convolutional neural network', 'botanical authentication', 'misidentification error', 'computer vision in botany'],
  },

  // ── Promote Integration ───────────────────────────────────────────
  {
    id: 'chattopadhyay-2023',
    pillar: 'integration',
    subtheme: 'Type 2 Diabetes Clinical Guideline',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-28-4.png',
    title: 'NICE/GRADE/AGREE II clinical guideline for adult type 2 diabetes care in Ayurveda',
    authors: 'Chattopadhyay et al.',
    year: 2023,
    journal: 'Frontiers in Medicine',
    doi: '10.3389/fmed.2023.1043715',
    url: 'https://doi.org/10.3389/fmed.2023.1043715',
    zoteroKey: 'DIWANLPY',
    summary:
      'Structured clinical guideline developed using NICE, GRADE, and AGREE II standards for adult Type 2 Diabetes care within Ayurvedic practice. Defines evidence-graded clinical recommendations alongside clear specialist referral pathways for safe co-management.',
    impact: 'Strengthens clinical governance, care coordination, and patient safety in chronic metabolic disease management.',
    institution: 'Integrative Clinical Guideline',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['clinical guideline', 'NICE GRADE AGREE II', 'type 2 diabetes care', 'evidence grading', 'Ayurvedic guidelines', 'methodological appraisal'],
  },
  {
    id: 'sindhu-2026',
    pillar: 'integration',
    subtheme: 'Real-World EMR Outcomes',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-4-1.jpg',
    title: 'Real-world electronic medical record outcomes across chronic and complex conditions',
    authors: 'Amritha Sindhu et al.',
    year: 2026,
    journal: 'Frontiers in Medicine',
    doi: '10.3389/fmed.2026.1895750',
    url: 'https://doi.org/10.3389/fmed.2026.1895750',
    zoteroKey: '3RJJCRIG',
    summary:
      'Real-world electronic medical record (EMR) outcomes study analyzing routine clinical data across oncology, oral mucositis, psoriasis, diabetes, and infertility. Captures real-world clinical practice patterns and patient outcomes across multiple chronic and supportive care conditions from EMR records.',
    impact: 'Demonstrates how structured EMR documentation supports real-world evidence generation and health-system integration.',
    institution: 'Multi-Condition Clinical Cohort',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['real-world evidence', 'electronic medical records', 'chronic conditions', 'outcome registries', 'observational outcomes', 'integrative care data'],
  },
  {
    id: 'shere-wolfe-2023',
    pillar: 'integration',
    subtheme: 'Postinfectious Symptoms Clinical Pilot',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-5-1.jpg',
    title: 'Twelve-month pilot of Ayurvedic diet and mind-body practice for chronic postinfectious symptoms',
    authors: 'Shere-Wolfe et al.',
    year: 2023,
    journal: 'Journal of Integrative and Complementary Medicine',
    doi: '10.1089/jicm.2023.0234',
    url: 'https://doi.org/10.1089/jicm.2023.0234',
    zoteroKey: 'LP6HNG2R',
    summary:
      'Twelve-month clinical pilot study evaluating an Ayurvedic dietary and mind-body intervention for participants with chronic postinfectious symptoms. Tracks participant adherence, feasibility, and symptom trajectories across a full 12-month follow-up period.',
    impact: 'Informs long-term supportive care protocols for persistent post-viral and postinfectious conditions.',
    institution: 'University of Maryland / USA',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['chronic postinfectious symptoms', 'Ayurvedic diet', 'mind-body practice', 'pilot study', 'post-viral fatigue', 'lifestyle intervention'],
  },
  {
    id: 'thottapillil-2021',
    pillar: 'integration',
    subtheme: 'Ayurveda–Biology Framework',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-55-6.jpg',
    title: "An 'Ayurveda-Biology' platform for integrative diabetes management",
    authors: 'Thottapillil et al.',
    year: 2021,
    journal: 'Journal of Ethnopharmacology',
    doi: '10.1016/j.jep.2020.113575',
    url: 'https://doi.org/10.1016/j.jep.2020.113575',
    zoteroKey: 'XZLG4ECX',
    summary:
      'Transdisciplinary narrative review and conceptual framework connecting holistic Ayurvedic diabetes principles with molecular biology and metabolic physiology. Identifies converging concepts around gastrointestinal-mediated glucose disposal and whole-body glucose homeostasis across holistic and molecular perspectives.',
    impact: 'Provides a shared scientific vocabulary linking whole-person care with molecular mechanisms for multi-targeted metabolic management.',
    institution: 'Translational & Molecular Framework',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['Ayurveda-Biology platform', 'integrative diabetes management', 'systems biology', 'mechanistic frameworks', 'translational research', 'precision Ayurveda'],
  },
  {
    id: 'egwumba-2026',
    pillar: 'integration',
    subtheme: 'UK Practitioner & NCD Integration',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-28-3.png',
    title: 'UK Ayurvedic practitioners on complementary NCD care and system integration',
    authors: 'Egwumba et al.',
    year: 2026,
    journal: 'PLoS ONE',
    doi: '10.1371/journal.pone.0360754',
    url: 'https://doi.org/10.1371/journal.pone.0360754',
    zoteroKey: 'QNEXV5J4',
    summary:
      "Qualitative/empirical study examining UK Ayurvedic practitioners' experiences and perspectives on complementary non-communicable disease (NCD) care and health-system integration. Highlights key facilitators, clinical boundaries, and integration challenges faced by practitioners delivering complementary NCD support in the UK.",
    impact: 'Informs policy, regulatory alignment, and safe workforce integration within broader non-communicable disease care pathways.',
    institution: 'United Kingdom',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['UK Ayurvedic practitioners', 'non-communicable disease', 'qualitative research', 'health system integration', 'practitioner perspectives', 'complementary care policy'],
  },
  {
    id: 'desai-2026',
    pillar: 'integration',
    subtheme: 'Supportive Oncology Lifestyle Program',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Screenshot_4.jpg',
    title: 'Implementation and evaluation of an integrated ayurveda-yoga education program for lifestyle modifications among people with cancer',
    authors: 'Desai et al.',
    year: 2026,
    journal: 'Supportive Care in Cancer',
    doi: '10.1007/s00520-026-11117-8',
    url: 'https://doi.org/10.1007/s00520-026-11117-8',
    zoteroKey: 'H4J63G6H',
    summary:
      'Retrospective mixed-methods program evaluation across three six-week virtual group cohorts enrolling 36 cancer patients (plus 20 qualitative interview participants) co-led weekly by an Ayurvedic physician and a yoga therapist. Found 80.6% (29/36) attended ≥3 sessions and 89% (24/27) of poll respondents were extremely satisfied, with strong agreement on diet/lifestyle knowledge (88%, 22/25) and stress reduction (73%, 19/26).',
    impact: 'Demonstrates practical feasibility and high patient acceptability for integrating virtual Ayurveda–Yoga lifestyle education into supportive cancer care.',
    institution: 'Memorial Sloan Kettering Cancer Center / USA',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['supportive oncology', 'integrative oncology', 'integrative yoga', 'cancer survivors', 'lifestyle programme', 'quality of life outcomes'],
  },
  {
    id: 'rao-2025',
    pillar: 'integration',
    subtheme: 'PCOS Weight Management Delphi Consensus',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/Rectangle-28-1-1.png',
    title: 'Establishing key components of a combined ayurvedic diet and yoga therapy program for weight management in women with polycystic ovary syndrome: a Delphi study',
    authors: 'Rao et al.',
    year: 2025,
    journal: 'BMC Complementary Medicine and Therapies',
    doi: '10.1186/s12906-025-05130-3',
    url: 'https://doi.org/10.1186/s12906-025-05130-3',
    zoteroKey: 'X4NU4Y2X',
    summary:
      'Delphi consensus study establishing core component recommendations for a combined Ayurvedic dietary and yoga therapy program for weight management in women with polycystic ovary syndrome. Produces structured consensus recommendations aimed at reducing cross-trial variation in intervention design for PCOS weight management.',
    impact: 'Provides a standardized protocol blueprint to improve trial comparability and clinical program design in integrative women\u2019s health.',
    institution: 'International Delphi Study',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['polycystic ovary syndrome', 'weight management', 'Delphi consensus', 'Ayurvedic diet', 'integrative yoga programme', 'women’s health research'],
  },
  {
    id: 'santhosh-2025',
    pillar: 'integration',
    subtheme: 'Psychotropic Metabolic Syndrome Clinical Pilot',
    // Governance 5.3 — topic-matched visual. match: thematic
    image: '/api/assets/goal/image-18-1.png',
    title:
      'Safety and potential utility of integrated Yoga and Ayurveda (IYA) intervention for psychotropic-associated metabolic syndrome in patients with severe mental disorders: A prospective single-arm pre-post pilot study',
    authors: 'Santhosh et al.',
    year: 2025,
    journal: 'Journal of Ayurveda and Integrative Medicine',
    doi: '10.1016/j.jaim.2025.101198',
    url: 'https://doi.org/10.1016/j.jaim.2025.101198',
    zoteroKey: '9XN2KL37',
    summary:
      'Prospective single-arm pre-post clinical pilot study enrolling 29 participants with severe mental disorders on psychotropics with metabolic syndrome (17 completers) evaluating a 45-day Triphala choorna (6 g twice daily) plus 10-minute yoga regimen. Observed statistically significant reductions in body weight (p < 0.001), BMI (p < 0.001), total cholesterol (p < 0.05), and triglycerides (p < 0.05), with no adverse effects or worsening of psychotic symptoms.',
    impact: 'Supports preliminary safety and metabolic adjuvant potential alongside renal/liver monitoring in patients receiving long-term psychotropic medications.',
    institution: 'Tertiary Mental Healthcare Hospital / South India',
    // Governance 5.3 — searchable concepts, in all three registers so that
    // semantic discovery can bridge them.
    seoKeywords: ['psychotropic metabolic syndrome', 'severe mental disorders', 'prospective pilot study', 'yoga intervention', 'metabolic outcomes', 'psychiatry integration'],
  },
];

/**
 * The drafted blocks, merged on by id.
 *
 * A drafted block is not a reviewed one: it carries no `reviewed` flag, so the card
 * shows the text without the "Editor reviewed" tag until an editor ticks it. Both live
 * in findings.json so a review is a one-line diff rather than a source edit.
 */
export const ARTICLES: Article[] = CURATED.map((a) => {
  const draft = findingsData[a.id];
  if (!draft) return a;
  return { ...a, findings: draft.text, reviewed: draft.reviewed === true ? true : a.reviewed };
});

export const byPillar = (p: PillarKey) => ARTICLES.filter((a) => a.pillar === p);
export const byId = (id: string) => ARTICLES.find((a) => a.id === id);