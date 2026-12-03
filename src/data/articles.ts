// Curated article data extracted verbatim from
// D:\Kimi\Zcode-SSG-library\Project-Docs\Existing-Docs\01-GOAL_Editorial_Governance_V2.md
// Each record carries the full citation, impact statement and (where given) institution,
// exactly as documented. These are the real curated selections — not generated samples.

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
    image: '/img/goal/171758616_l.png',
  },
  evidence: {
    name: 'Connect Evidence',
    short: 'Evidence',
    route: '/connect/',
    role: 'Clinical & Human Outcomes',
    description:
      'Centers clinical and evidence-based literature — including clinical trials, observational studies, case series, and human- or patient-focused research — organized into accessible starting collections.',
    image: '/img/goal/Rectangle-28-3.png',
  },
  innovation: {
    name: 'Drive Innovation',
    short: 'Innovation',
    route: '/innovation/',
    role: 'Computational, Mechanistic & Translational Science',
    description:
      'Brings together peer-reviewed studies and reviews on data-driven, digital, computational, and translational (Ayurceuticals) research, such as Prakriti, big data, digital health, virtual trials, and in silico pharmacology.',
    image: '/img/goal/image-18-1.png',
  },
  integration: {
    name: 'Promote Integration',
    short: 'Integration',
    route: '/promote/',
    role: 'Health Systems, Policy & Real-World Practice',
    description:
      'Gathers literature and reference materials on chronic disease context, quality and safety, regulation, policy, and healthcare integration.',
    image: '/img/goal/Rectangle-28-1-1.png',
  },
};

export const SOURCE_CATEGORIES = [
  { key: 'classical', name: 'Classical Texts', pillar: 'Explore Ayurveda' },
  { key: 'clinical', name: 'Clinical Studies', pillar: 'Connect Evidence' },
  { key: 'research', name: 'Research Papers & Scholarly Literature', pillar: 'Drive Innovation / Promote Integration' },
  { key: 'media', name: 'Media, Books & Reference Resources', pillar: 'Across collections' },
] as const;

export const ARTICLES: Article[] = [
  // ── Explore Ayurveda ──────────────────────────────────────────────
  {
    id: 'jaiswal-2017',
    pillar: 'explore',
    subtheme: 'History & Doctrinal Principles',
    title: 'A glimpse of Ayurveda – The forgotten history and principles of Indian traditional medicine',
    authors: 'Jaiswal & Williams',
    year: 2017,
    journal: 'Journal of Traditional and Complementary Medicine',
    doi: '10.1016/j.jtcme.2016.02.002',
    url: 'https://doi.org/10.1016/j.jtcme.2016.02.002',
    summary:
      'Foundational narrative review surveying the historical lineage, core theoretical principles, and doctrinal concepts of Ayurveda as a traditional system of medicine. Summarizes foundational principles of Ayurveda and highlights how differences in theoretical doctrines across traditions affect cross-system understanding and natural-product research.',
    impact:
      'Offers students, researchers, and readers a clear conceptual anchor for exploring classical principles and comparing traditional medical systems.',
    institution: null,
  },
  {
    id: 'joshi-2018',
    pillar: 'explore',
    subtheme: 'History / Manuscript Studies',
    title: 'Exclusivity of the Bower Manuscript — Naavaneetakam',
    authors: 'Joshi',
    year: 2018,
    journal: 'Annals Ayurvedic Med',
    doi: null,
    url: 'https://www.bibliomed.org/mnsfulltext/70/70-1535602892.pdf?1663740785',
    summary:
      'Manuscript and textual review examining Naavaneetakam within the Bower Manuscript, a birch-bark medical compendium dating to around the fourth to sixth century CE. Documents distinctive therapeutic prescriptions, atypical disease etiologies, and unfamiliar disease names preserved in the manuscript compendium.',
    impact:
      'Expands textual scholarship beyond standard Samhitas and identifies historical leads that can inform structured applied research.',
    institution: null,
  },
  {
    id: 'dave-2024',
    pillar: 'explore',
    subtheme: 'History / Visionaries',
    title: 'Sushruta: The Father of Indian Surgical History',
    authors: 'Dave et al.',
    year: 2024,
    journal: 'Plastic and Reconstructive Surgery Global Open',
    doi: '10.1097/GOX.0000000000005715',
    url: 'https://doi.org/10.1097/GOX.0000000000005715',
    summary:
      'Historical surgical review examining Sushruta and the Suśrutasaṃhitā across anatomical, pathological, and reconstructive/plastic surgical principles. Highlights early surgical techniques, emphasis on cleanliness and cadaver dissection, and reconstructive procedures documented in the classical surgical tradition.',
    impact: 'Connects ancient surgical history with modern plastic and reconstructive surgery scholarship.',
    institution: null,
  },
  {
    id: 'zysk-2026',
    pillar: 'explore',
    subtheme: 'History of Anatomical Dissection',
    title: 'Ayurvedic Dissection: Tracing its South Asian and Westward Journey',
    authors: 'Zysk',
    year: 2026,
    journal: 'History of Science in South Asia',
    doi: '10.18732/hssa132',
    url: 'https://doi.org/10.18732/hssa132',
    summary:
      'Philological and historical textual study tracing the Suśrutasaṃhitā human dissection passage across Nepalese manuscripts, the Aṣṭāṅgasaṃgraha, vulgate editions, and twelfth-century Salernitan texts. Tracks textual and linguistic shifts across South Asian recensions and examines how gentle dissection methods may have reached medieval Salerno via Arabic translations from Baghdad.',
    impact:
      'Demonstrates rigorous manuscript philology and cross-regional medical history tracing South Asian contributions into European medical literature.',
    institution: null,
  },
  {
    id: 'vasseur-2025',
    pillar: 'explore',
    subtheme: 'Medical Ethics & Foundations',
    title: 'The Āyurveda and the Four Principles of Medical Ethics',
    authors: 'Vasseur & Cohen',
    year: 2025,
    journal: 'Religions',
    doi: '10.3390/rel16070847',
    url: 'https://doi.org/10.3390/rel16070847',
    summary:
      'Comparative bioethics analysis examining moral frameworks in Āyurveda alongside the four principles of Western biomedical ethics (beneficence, non-maleficence, autonomy, and justice) across conceptual and clinical domains. Identifies shared emphasis on beneficence and non-maleficence while contrasting how autonomy and justice are conceptualized across the two traditions.',
    impact:
      'Helps clinicians, educators, and integrative care teams navigate ethical decision-making across distinct cultural traditions by clarifying where biomedical principles align with or diverge from classical Āyurveda moral reasoning.',
    institution: null,
  },

  // ── Connect Evidence ──────────────────────────────────────────────
  {
    id: 'chattopadhyay-2022',
    pillar: 'evidence',
    subtheme: 'Type 2 Diabetes Meta-Analysis',
    title:
      'Effectiveness and Safety of Ayurvedic Medicines in Type 2 Diabetes Mellitus Management: A Systematic Review and Meta-Analysis',
    authors: 'Chattopadhyay et al.',
    year: 2022,
    journal: 'Frontiers in Pharmacology',
    doi: '10.3389/fphar.2022.821810',
    url: 'https://doi.org/10.3389/fphar.2022.821810',
    summary:
      'Large-scale systematic review and meta-analysis synthesizing 199 clinical trials encompassing 21,191 participants with Type 2 Diabetes mellitus. Reports statistically significant reductions in HbA1c and fasting blood glucose associated with Ayurvedic medicine interventions.',
    impact: 'Provides high-scale quantitative evidence on glycemic control for a major global chronic metabolic condition.',
    institution: 'University of Nottingham / UK',
  },
  {
    id: 'tiemtad-2026',
    pillar: 'evidence',
    subtheme: 'Cognitive Function Network Meta-Analysis',
    title: 'Comparative effects of Bacopa monnieri and Ginkgo biloba on cognitive functions: A systematic review and network meta-analysis',
    authors: 'Tiemtad et al.',
    year: 2026,
    journal: 'Phytomedicine',
    doi: '10.1016/j.phymed.2026.157915',
    url: 'https://doi.org/10.1016/j.phymed.2026.157915',
    summary:
      'Systematic review and network meta-analysis of 29 clinical trials involving 2,107 adult participants comparing Bacopa monnieri (Brahmi) and Ginkgo biloba. Finds high-dose Bacopa monnieri outperforms Ginkgo biloba and placebo for working and short-term memory outcomes.',
    impact: 'Helps clarify comparative efficacy and dosage distinctions for memory-related botanical interventions.',
    institution: 'Naresuan University / Thailand',
  },
  {
    id: 'jeitler-2021',
    pillar: 'evidence',
    subtheme: 'Irritable Bowel Syndrome Clinical Trial',
    title:
      'Ayurvedic vs. Conventional Nutritional Therapy Including Low-FODMAP Diet for Patients With Irritable Bowel Syndrome — A Randomized Controlled Trial',
    authors: 'Jeitler et al.',
    year: 2021,
    journal: 'Frontiers in Medicine',
    doi: '10.3389/fmed.2021.622029',
    url: 'https://doi.org/10.3389/fmed.2021.622029',
    summary:
      'Randomized controlled clinical trial (69 participants analyzed across Ayurvedic [n = 35] and conventional [n = 34] nutritional therapy arms) comparing Ayurvedic nutritional therapy against conventional nutritional therapy including the Low-FODMAP diet in patients with Irritable Bowel Syndrome. Demonstrates a statistically significant advantage for Ayurvedic nutritional therapy over the Low-FODMAP comparator (p = 0.035).',
    impact: 'Supports dietary-based integrative care strategies for managing functional gastrointestinal symptoms.',
    institution: 'Charité – Universitätsmedizin Berlin / Germany',
  },
  {
    id: 'kessler-2022',
    pillar: 'evidence',
    subtheme: 'Knee Osteoarthritis Clinical Trial',
    title: 'Ayurveda in Knee Osteoarthritis — Secondary Analyses of a Randomized Controlled Trial',
    authors: 'Kessler et al.',
    year: 2022,
    journal: 'Journal of Clinical Medicine',
    doi: '10.3390/jcm11113047',
    url: 'https://doi.org/10.3390/jcm11113047',
    summary:
      'Randomized controlled clinical trial analysis of 151 participants evaluating whole-systems Ayurvedic care compared with conventional care in knee osteoarthritis. Shows significant reductions in knee osteoarthritis pain and disability with whole-systems Ayurvedic care relative to conventional care.',
    impact: 'Provides clinically relevant evidence for multi-component non-surgical management of chronic knee osteoarthritis.',
    institution: 'Charité – Universitätsmedizin Berlin / Germany',
  },
  {
    id: 'furst-2011',
    pillar: 'evidence',
    subtheme: 'Rheumatoid Arthritis Double-Blind Clinical Trial',
    title:
      'Double-Blind, Randomized, Controlled, Pilot Study Comparing Classic Ayurvedic Medicine, Methotrexate, and Their Combination in Rheumatoid Arthritis',
    authors: 'Furst et al.',
    year: 2011,
    journal: 'Journal of Clinical Rheumatology',
    doi: '10.1097/RHU.0b013e31821c0310',
    url: 'https://doi.org/10.1097/RHU.0b013e31821c0310',
    summary:
      'Double-blind, double-dummy randomized controlled clinical trial enrolling 63 participants (43 completing 24 weeks and 40 completing 36 weeks) comparing individualized classical Ayurveda against standard methotrexate and their combination in Rheumatoid Arthritis. Demonstrates comparable clinical efficacy across individualized classical Ayurveda, methotrexate, and combination therapy with fewer side effects reported in the Ayurvedic arm.',
    impact: 'Exemplifies rigorous blinded head-to-head clinical trial methodology in chronic inflammatory arthritis.',
    institution: 'UCLA & University of Washington / USA',
  },

  // ── Drive Innovation ──────────────────────────────────────────────
  {
    id: 'fauzi-2013',
    pillar: 'innovation',
    subtheme: 'Chemogenomics of Ayurvedic Formulations',
    title: 'Chemogenomics approaches to rationalizing the mode-of-action of traditional Chinese and Ayurvedic medicines',
    authors: 'Mohd Fauzi et al.',
    year: 2013,
    journal: 'Journal of Chemical Information and Modeling',
    doi: '10.1021/ci3005513',
    url: 'https://doi.org/10.1021/ci3005513',
    summary:
      'Cheminformatics and in silico target-prediction study mapping molecular modes of action across Ayurvedic formulations and classical remedies (~75+ citations). Connects Ayurvedic anticancer and metabolic compound classes to protein targets including steroid-5-alpha-reductase, P-glycoprotein efflux pumps, and glucose-regulating pathways.',
    impact: 'Provides a computational chemogenomics framework to rationalize multi-herb synergy and mechanism hypotheses.',
    institution: 'University of Cambridge / UK',
  },
  {
    id: 'yalamanchili-2017',
    pillar: 'innovation',
    subtheme: 'Phytochemical Inhibitor Identification',
    title: 'Utilizing Ayurvedic literature for the identification of novel phytochemical inhibitors of botulinum neurotoxin A',
    authors: 'Yalamanchili et al.',
    year: 2017,
    journal: 'Journal of Ethnopharmacology',
    doi: '10.1016/j.jep.2016.07.069',
    url: 'https://doi.org/10.1016/j.jep.2016.07.069',
    summary:
      'Literature-guided virtual and experimental screening of 570 constituent phytochemicals from 14 Ayurvedic plants targeting botulinum neurotoxin A light chain (~70+ citations). Identifies candidates including acoric acid and selected flavonoids/coumarins achieving 50–60% inhibition via ensemble molecular docking and in vitro HPLC protease assays.',
    impact:
      'Demonstrates how systematic mining of classical Ayurvedic formularies can uncover concrete bioactive phytochemical inhibitors and chemical scaffolds.',
    institution: 'University of Mississippi / USA',
  },
  {
    id: 'gilca-2015',
    pillar: 'innovation',
    subtheme: 'Quantitative Validation of Rasa Pharmacology',
    title: 'Taste of medicinal plants: A potential tool in predicting ethnopharmacological activities?',
    authors: 'Gilca & Barbulescu',
    year: 2015,
    journal: 'Journal of Ethnopharmacology',
    doi: '10.1016/j.jep.2015.08.040',
    url: 'https://doi.org/10.1016/j.jep.2015.08.040',
    summary:
      'Statistical mapping study evaluating Ayurvedic Rasa–Karman (taste–activity) relationships across 183 Ayurvedic medicinal plants and 121 pharmacological actions (~45+ citations). Identifies 109 statistically significant associations (p < 0.05) linking classical taste classifications to documented pharmacological activities.',
    impact: 'Establishes a quantitative statistical basis for using classical sensory/taste attributes to prioritize bioprospecting candidates.',
    institution: 'Carol Davila University / Romania',
  },
  {
    id: 'tiwari-2017',
    pillar: 'innovation',
    subtheme: 'Machine Learning for Prakriti Stratification',
    title: 'Recapitulation of Ayurveda constitution types by machine learning of phenotypic traits',
    authors: 'Tiwari et al.',
    year: 2017,
    journal: 'PLoS ONE',
    doi: '10.1371/journal.pone.0185380',
    url: 'https://doi.org/10.1371/journal.pone.0185380',
    summary:
      'Ayurgenomics and machine learning study analyzing phenotypic traits across extreme Prakriti constitution types (Vata, Pitta, Kapha; 147 healthy participants modeled with validation across a cohort screening 10,100 participants using clustering, Random Forests, and LASSO; ~55+ citations). Independently recapitulates the three classical Prakriti clusters from multidimensional physiological and behavioral traits with high classification performance.',
    impact: 'Provides a reproducible computational stratification approach for precision-medicine and endophenotype research.',
    institution: 'CSIR-IGIB & KEM Hospital / India',
  },
  {
    id: 'lankasena-2024',
    pillar: 'innovation',
    subtheme: 'Deep-Learning Plant Authentication',
    title: 'Misidentifications in ayurvedic medicinal plants: Convolutional neural network (CNN) to overcome identification confusions',
    authors: 'Lankasena et al.',
    year: 2024,
    journal: 'Computers in Biology and Medicine',
    doi: '10.1016/j.compbiomed.2024.109349',
    url: 'https://doi.org/10.1016/j.compbiomed.2024.109349',
    summary:
      'Computer-vision study cataloging 1,358 medicinal flowering plants used in Ayurveda and training Convolutional Neural Networks (EfficientNet-B0) to distinguish confusable species. Achieves 96.16% validation accuracy in classifying morphologically similar medicinal plant species prone to misidentification.',
    impact: 'Delivers a scalable digital quality-control tool to reduce botanical misidentification and raw-material adulteration.',
    institution: 'University of Sri Jayewardenepura / Sri Lanka',
  },

  // ── Promote Integration ───────────────────────────────────────────
  {
    id: 'chattopadhyay-2023',
    pillar: 'integration',
    subtheme: 'Type 2 Diabetes Clinical Guideline',
    title: 'NICE/GRADE/AGREE II clinical guideline for adult type 2 diabetes care in Ayurveda',
    authors: 'Chattopadhyay et al.',
    year: 2023,
    journal: 'Frontiers in Medicine',
    doi: '10.3389/fmed.2023.1043715',
    url: 'https://doi.org/10.3389/fmed.2023.1043715',
    summary:
      'Structured clinical guideline developed using NICE, GRADE, and AGREE II standards for adult Type 2 Diabetes care within Ayurvedic practice. Defines evidence-graded clinical recommendations alongside clear specialist referral pathways for safe co-management.',
    impact: 'Strengthens clinical governance, care coordination, and patient safety in chronic metabolic disease management.',
    institution: 'Integrative Clinical Guideline',
  },
  {
    id: 'sindhu-2026',
    pillar: 'integration',
    subtheme: 'Real-World EMR Outcomes',
    title: 'Real-world electronic medical record outcomes across chronic and complex conditions',
    authors: 'Amritha Sindhu et al.',
    year: 2026,
    journal: 'Frontiers in Medicine',
    doi: '10.3389/fmed.2026.1895750',
    url: 'https://doi.org/10.3389/fmed.2026.1895750',
    summary:
      'Real-world electronic medical record (EMR) outcomes study analyzing routine clinical data across oncology, oral mucositis, psoriasis, diabetes, and infertility. Captures real-world clinical practice patterns and patient outcomes across multiple chronic and supportive care conditions from EMR records.',
    impact: 'Demonstrates how structured EMR documentation supports real-world evidence generation and health-system integration.',
    institution: 'Multi-Condition Clinical Cohort',
  },
  {
    id: 'shere-wolfe-2023',
    pillar: 'integration',
    subtheme: 'Postinfectious Symptoms Clinical Pilot',
    title: 'Twelve-month pilot of Ayurvedic diet and mind-body practice for chronic postinfectious symptoms',
    authors: 'Shere-Wolfe et al.',
    year: 2023,
    journal: 'Journal of Integrative and Complementary Medicine',
    doi: '10.1089/jicm.2023.0234',
    url: 'https://doi.org/10.1089/jicm.2023.0234',
    summary:
      'Twelve-month clinical pilot study evaluating an Ayurvedic dietary and mind-body intervention for participants with chronic postinfectious symptoms. Tracks participant adherence, feasibility, and symptom trajectories across a full 12-month follow-up period.',
    impact: 'Informs long-term supportive care protocols for persistent post-viral and postinfectious conditions.',
    institution: 'University of Maryland / USA',
  },
  {
    id: 'thottapillil-2021',
    pillar: 'integration',
    subtheme: 'Ayurveda–Biology Framework',
    title: "An 'Ayurveda-Biology' platform for integrative diabetes management",
    authors: 'Thottapillil et al.',
    year: 2021,
    journal: 'Journal of Ethnopharmacology',
    doi: '10.1016/j.jep.2020.113575',
    url: 'https://doi.org/10.1016/j.jep.2020.113575',
    summary:
      'Transdisciplinary narrative review and conceptual framework connecting holistic Ayurvedic diabetes principles with molecular biology and metabolic physiology. Identifies converging concepts around gastrointestinal-mediated glucose disposal and whole-body glucose homeostasis across holistic and molecular perspectives.',
    impact: 'Provides a shared scientific vocabulary linking whole-person care with molecular mechanisms for multi-targeted metabolic management.',
    institution: 'Translational & Molecular Framework',
  },
  {
    id: 'egwumba-2026',
    pillar: 'integration',
    subtheme: 'UK Practitioner & NCD Integration',
    title: 'UK Ayurvedic practitioners on complementary NCD care and system integration',
    authors: 'Egwumba et al.',
    year: 2026,
    journal: 'PLoS ONE',
    doi: '10.1371/journal.pone.0360754',
    url: 'https://doi.org/10.1371/journal.pone.0360754',
    summary:
      "Qualitative/empirical study examining UK Ayurvedic practitioners' experiences and perspectives on complementary non-communicable disease (NCD) care and health-system integration. Highlights key facilitators, clinical boundaries, and integration challenges faced by practitioners delivering complementary NCD support in the UK.",
    impact: 'Informs policy, regulatory alignment, and safe workforce integration within broader non-communicable disease care pathways.',
    institution: 'United Kingdom',
  },
  {
    id: 'desai-2026',
    pillar: 'integration',
    subtheme: 'Supportive Oncology Lifestyle Program',
    title: 'Implementation and evaluation of an integrated ayurveda-yoga education program for lifestyle modifications among people with cancer',
    authors: 'Desai et al.',
    year: 2026,
    journal: 'Supportive Care in Cancer',
    doi: '10.1007/s00520-026-11117-8',
    url: 'https://doi.org/10.1007/s00520-026-11117-8',
    summary:
      'Retrospective mixed-methods program evaluation across three six-week virtual group cohorts enrolling 36 cancer patients (plus 20 qualitative interview participants) co-led weekly by an Ayurvedic physician and a yoga therapist. Found 80.6% (29/36) attended ≥3 sessions and 89% (24/27) of poll respondents were extremely satisfied, with strong agreement on diet/lifestyle knowledge (88%, 22/25) and stress reduction (73%, 19/26).',
    impact: 'Demonstrates practical feasibility and high patient acceptability for integrating virtual Ayurveda–Yoga lifestyle education into supportive cancer care.',
    institution: 'Memorial Sloan Kettering Cancer Center / USA',
  },
  {
    id: 'rao-2025',
    pillar: 'integration',
    subtheme: 'PCOS Weight Management Delphi Consensus',
    title: 'Establishing key components of a combined ayurvedic diet and yoga therapy program for weight management in women with polycystic ovary syndrome: a Delphi study',
    authors: 'Rao et al.',
    year: 2025,
    journal: 'BMC Complementary Medicine and Therapies',
    doi: '10.1186/s12906-025-05130-3',
    url: 'https://doi.org/10.1186/s12906-025-05130-3',
    summary:
      'Delphi consensus study establishing core component recommendations for a combined Ayurvedic dietary and yoga therapy program for weight management in women with polycystic ovary syndrome. Produces structured consensus recommendations aimed at reducing cross-trial variation in intervention design for PCOS weight management.',
    impact: 'Provides a standardized protocol blueprint to improve trial comparability and clinical program design in integrative women\u2019s health.',
    institution: 'International Delphi Study',
  },
  {
    id: 'santhosh-2025',
    pillar: 'integration',
    subtheme: 'Psychotropic Metabolic Syndrome Clinical Pilot',
    title:
      'Safety and potential utility of integrated Yoga and Ayurveda (IYA) intervention for psychotropic-associated metabolic syndrome in patients with severe mental disorders: A prospective single-arm pre-post pilot study',
    authors: 'Santhosh et al.',
    year: 2025,
    journal: 'Journal of Ayurveda and Integrative Medicine',
    doi: '10.1016/j.jaim.2025.101198',
    url: 'https://doi.org/10.1016/j.jaim.2025.101198',
    summary:
      'Prospective single-arm pre-post clinical pilot study enrolling 29 participants with severe mental disorders on psychotropics with metabolic syndrome (17 completers) evaluating a 45-day Triphala choorna (6 g twice daily) plus 10-minute yoga regimen. Observed statistically significant reductions in body weight (p < 0.001), BMI (p < 0.001), total cholesterol (p < 0.05), and triglycerides (p < 0.05), with no adverse effects or worsening of psychotic symptoms.',
    impact: 'Supports preliminary safety and metabolic adjuvant potential alongside renal/liver monitoring in patients receiving long-term psychotropic medications.',
    institution: 'Tertiary Mental Healthcare Hospital / South India',
  },
];

export const byPillar = (p: PillarKey) => ARTICLES.filter((a) => a.pillar === p);
export const byId = (id: string) => ARTICLES.find((a) => a.id === id);