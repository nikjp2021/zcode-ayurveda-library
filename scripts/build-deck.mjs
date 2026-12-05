/* eslint-disable */
/**
 * Build the team-facing deck explaining how G.O.A.L. works.
 *
 *   node scripts/build-deck.mjs
 *
 * Non-technical audience — which is not the same as a trivial one. So this deck
 * shows the system rather than describing it: three of its slides are drawn
 * mock-ups of the real screens, using the real numbers and the real records a
 * visitor actually gets back. A slide that says "search works" teaches nobody
 * anything; a slide showing a question, six retrieved records with their cosine
 * scores, and an answer carrying [1] [2] [3] needs no explanation.
 *
 * The examples are live data, gathered while building the deck:
 *   keyword  "ashwagandha"  → 93 records in the 11,399-record index
 *   meaning  "ashwagandha and stress" → 6 records, 0.806 .. 0.760
 * The semantic hits include papers about anxiety and Withania somnifera that
 * never use the word "stress" in the way the question phrased it — which is the
 * whole point of the slide they appear on.
 *
 * Every figure comes from the running system (/api/status, the mirror, Zotero's
 * own counters), never from an earlier draft. Palette and type are the site's own
 * — deep teal, copper, Georgia/Arial — so the deck and the product look like the
 * same organisation.
 */

import { pathToFileURL } from 'node:url';
const pptxgen = (await import(pathToFileURL('C:/Users/nikT2/AppData/Roaming/npm/node_modules/pptxgenjs/dist/pptxgen.es.js').href)).default;

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.author = 'G.O.A.L.';
pres.title = 'How G.O.A.L. works';

const W = 13.33, H = 7.5, M = 0.6;

// Palette: the site's own, used the same way on every slide.
const DARK = '0B3B3F';      // deep teal, title + closing
const PRIMARY = '00737A';   // GOAL teal
const ACCENT = 'AF6E5A';    // GOAL copper — used sparingly
const TINT = 'E9F2F2';      // a light tint of the primary
const PAPER = 'FFFFFF';
const INK = '1F2A2B';
const MUTED = '6B7B7C';
const TITLE_FONT = 'Georgia';
const BODY_FONT = 'Arial';

const RR = pres.shapes.ROUNDED_RECTANGLE;

const rect = (s, x, y, w, h, fill, extra = {}) =>
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: fill }, ...extra });

const rounded = (s, x, y, w, h, fill, extra = {}) =>
  s.addShape(RR, { x, y, w, h, fill: { color: fill }, rectRadius: 0.06, ...extra });

/** Section label + hairlines are not used: grouping is by alignment and weight. */
function slideTitle(s, kicker, title) {
  if (kicker) s.addText(kicker, { x: M, y: 0.42, w: W - 2 * M, h: 0.3, fontSize: 13, fontFace: BODY_FONT, color: PRIMARY, bold: true, charSpacing: 2, margin: 0 });
  s.addText(title, { x: M, y: 0.72, w: W - 2 * M, h: 0.85, fontSize: 32, fontFace: TITLE_FONT, color: INK, bold: true, margin: 0 });
}

function slideNumber(s, n) {
  s.addText(String(n), { x: W - M - 0.5, y: H - 0.62, w: 0.5, h: 0.3, fontSize: 12, fontFace: BODY_FONT, color: MUTED, align: 'right', margin: 0 });
}

// ── drawn UI pieces ────────────────────────────────────────────────

/** A browser window: chrome bar, three dots, and the content drawn inside. */
function browser(s, x, y, w, h) {
  rounded(s, x, y, w, h, PAPER, { line: { color: 'C9D6D6', width: 1 }, shadow: { type: 'outer', color: '000000', blur: 10, offset: 2, angle: 90, opacity: 0.08 } });
  rect(s, x, y, w, 0.32, 'F1F5F5');
  ['#D96B5A', '#E8B44A', '#5AAE72'].forEach((c, i) =>
    s.addShape(pres.shapes.OVAL, { x: x + 0.16 + i * 0.19, y: y + 0.1, w: 0.12, h: 0.12, fill: { color: c } }),
  );
  s.addText('goal-ayurveda-library.pages.dev', { x: x + 1.0, y: y + 0.06, w: w - 2.2, h: 0.22, fontSize: 9.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });
}

/** A search field with a typed query in it. */
function searchField(s, x, y, w, q, placeholder) {
  rounded(s, x, y, w, 0.42, PAPER, { line: { color: PRIMARY, width: 1 } });
  s.addText('⌕', { x: x + 0.12, y: y + 0.05, w: 0.3, h: 0.32, fontSize: 15, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText(q || placeholder || '', { x: x + 0.42, y: y + 0.08, w: w - 0.6, h: 0.28, fontSize: 12, fontFace: BODY_FONT, color: q ? INK : '9AA8A8', margin: 0 });
}

/** A result row: title, one line of meta, and a score bar when it is a scored hit. */
function resultRow(s, x, y, w, title, meta, score, hi) {
  rounded(s, x, y, w, 0.62, hi ? TINT : PAPER, { line: { color: hi ? PRIMARY : 'E1E8E8', width: hi ? 1 : 0.75 } });
  s.addText(title, { x: x + 0.14, y: y + 0.06, w: w - 1.0, h: 0.28, fontSize: 11.5, fontFace: BODY_FONT, color: INK, bold: hi, margin: 0 });
  s.addText(meta, { x: x + 0.14, y: y + 0.32, w: w - 1.0, h: 0.24, fontSize: 9.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  if (score != null) {
    const barW = (w - 0.95) * Math.max(0.05, score);
    s.addShape(pres.shapes.RECTANGLE, { x: x + 0.14, y: y + 0.55, w: w - 0.3, h: 0.05, fill: { color: 'E1E8E8' } });
    s.addShape(pres.shapes.RECTANGLE, { x: x + 0.14, y: y + 0.55, w: barW, h: 0.05, fill: { color: ACCENT } });
    s.addText(score.toFixed(3), { x: x + w - 0.72, y: y + 0.16, w: 0.6, h: 0.24, fontSize: 10, fontFace: BODY_FONT, color: ACCENT, bold: true, align: 'right', margin: 0 });
  }
}

/** A citation chip: the [n] a reader clicks. */
function citeChip(s, x, y, n, size = 0.26) {
  s.addShape(pres.shapes.OVAL, { x, y, w: size, h: size, fill: { color: ACCENT } });
  s.addText(String(n), { x, y: y + 0.015, w: size, h: size, fontSize: 10, fontFace: BODY_FONT, color: PAPER, bold: true, align: 'center', margin: 0 });
}

/** A button, as the site draws them. */
function button(s, x, y, w, h, label, kind) {
  const fill = kind === 'copper' ? ACCENT : kind === 'ghost' ? PAPER : PRIMARY;
  const line = kind === 'ghost' ? { color: 'C9D6D6', width: 1 } : undefined;
  rounded(s, x, y, w, h, fill, line ? { line } : {});
  s.addText(label, { x, y: y + (h - 0.24) / 2, w, h: 0.24, fontSize: 10.5, fontFace: BODY_FONT, color: PAPER, bold: true, align: 'center', margin: 0 });
}

/** One stage of the pipeline: name, figure, mechanism. */
function stage(s, x, y, w, h, name, figure, detail, fill, extra = {}) {
  rounded(s, x, y, w, h, fill, extra);
  s.addText(name, { x: x + 0.2, y: y + 0.13, w: w - 0.4, h: 0.34, fontSize: 15, fontFace: TITLE_FONT, color: fill === TINT ? PRIMARY : INK, bold: true, margin: 0 });
  s.addText(figure, { x: x + 0.2, y: y + 0.5, w: w - 0.4, h: 0.55, fontSize: 30, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText(detail, { x: x + 0.2, y: y + 1.1, w: w - 0.4, h: h - 1.22, fontSize: 12, fontFace: BODY_FONT, color: MUTED, margin: 0 });
}

function flowArrow(s, x, y) {
  s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w: 0.4, h: 0.34, fill: { color: PRIMARY } });
}

// ── 1. Title ───────────────────────────────────────────────────────
{
  const s = pres.addSlide();
  s.background = { color: DARK };
  s.addText('G.O.A.L.', { x: M, y: 1.75, w: W - 2 * M, h: 0.4, fontSize: 20, fontFace: BODY_FONT, color: ACCENT, bold: true, charSpacing: 4, margin: 0 });
  s.addText('How the library works', { x: M, y: 2.25, w: W - 2 * M, h: 1.5, fontSize: 54, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText(
    'A guide for the team: 49,900 records made searchable by meaning, a console where a person still decides what you see first, and answers that name the papers they came from.',
    { x: M, y: 3.85, w: 9.6, h: 1.3, fontSize: 19, fontFace: BODY_FONT, color: 'BFD8D8', margin: 0 },
  );
  s.addText('Global Online Ayurveda Library · Santhigram Foundation', { x: M, y: H - 1.1, w: W - 2 * M, h: 0.4, fontSize: 13, fontFace: BODY_FONT, color: '8FB3B3', margin: 0 });
}

// ── 2. The scale of it ─────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE SCALE', 'This is a library, not a website with articles in it.');
  s.addText('Everything on the next slides runs nightly, without anyone asking, over a collection this size.',
    { x: M, y: 1.62, w: 11.5, h: 0.5, fontSize: 17, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  const facts = [
    ['49,900', 'items in the team’s library in Zotero — the whole group, not a curated slice of it'],
    ['44.4 MB', 'of source data pulled out of that library and re-read for changes every night'],
    ['11,442', 'placements by meaning: 384 numbers per record, compared by cosine similarity'],
    ['10,384', 'records whose full abstracts the AI can read and quote from'],
  ];
  facts.forEach(([n, label], i) => {
    const x = M + (i % 2) * 6.2;
    const y = 2.3 + Math.floor(i / 2) * 1.9;
    s.addText(n, { x, y, w: 5.9, h: 1.0, fontSize: 50, fontFace: TITLE_FONT, color: i === 0 ? PRIMARY : INK, bold: true, margin: 0 });
    s.addText(label, { x, y: y + 1.0, w: 5.9, h: 0.8, fontSize: 15, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('11,399 of those records are published on the site, once duplicate keys are merged — and a curator can reach the other 38,501 from the console and place one.',
    { x: M, y: H - 1.15, w: 11.5, h: 0.7, fontSize: 16, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 2);
}

// ── 3. Search that does not wait ───────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'SEARCH BY EXACT WORDS', 'Search that does not wait');
  s.addText('A visitor types a word and sees results before the request has finished travelling. That is not a trick: the whole index is already in their hands.',
    { x: M, y: 1.62, w: 11.6, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  browser(s, M, 2.35, 5.9, 3.45);
  searchField(s, M + 0.25, 2.5, 5.4, 'ashwagandha', 'Search the library…');
  s.addText('93 records · ranked as you type', { x: M + 0.25, y: 3.0, w: 5.4, h: 0.26, fontSize: 10, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
  resultRow(s, M + 0.25, 3.32, 5.4, 'Comparative Study to Evaluate the Efficacy of Ashwagandha Ghrita Nasya…', 'Int. J. Ayurveda & Pharma Research, 2026', null, true);
  resultRow(s, M + 0.25, 3.99, 5.4, 'Safe prolonged prophylactic use and tolerability of Ashwagandha following COVID…', 'Frontiers in Medicine', null, false);
  resultRow(s, M + 0.25, 4.66, 5.4, 'Prevention of Early Onset of Breast Cancer With Ashwagandha', 'Molecular Carcinogenesis, 2026', null, false);

  // What makes it instant, stated as three facts beside the mock.
  const how = [
    ['6.6 MB', 'the whole index — titles, authors, tags, abstracts for 11,399 records'],
    ['One download', 'with the page, then never again: it is scored on the reader’s own machine'],
    ['Zero requests', 'no round trip to our servers, so results appear as the keys are pressed'],
  ];
  how.forEach(([n, label], i) => {
    const y = 2.5 + i * 1.15;
    s.addText(n, { x: M + 6.5, y, w: 6.0, h: 0.45, fontSize: 22, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(label, { x: M + 6.5, y: y + 0.45, w: 6.0, h: 0.6, fontSize: 14, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('Nothing is sent anywhere and nothing is waited for — which is also why the whole collection can be searched this way and a browser bundle could never hold it.',
    { x: M, y: 6.0, w: 11.6, h: 0.5, fontSize: 14, fontFace: BODY_FONT, color: ACCENT, margin: 0 });
  slideNumber(s, 3);
}

// ── 4. Search by meaning ───────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'SEARCH BY MEANING', 'Found by what it is about, not by the words it uses');
  s.addText('A real question, and the six records the library actually returned — live, when this deck was built.',
    { x: M, y: 1.62, w: 11.6, h: 0.5, fontSize: 17, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  browser(s, M, 2.3, 6.3, 4.2);
  searchField(s, M + 0.25, 2.45, 5.8, 'ashwagandha and stress', '');
  resultRow(s, M + 0.25, 3.0, 5.8, 'A standardized Ashwagandha root extract alleviates stress, anxiety…', '2024 · 0.806', 0.806, true);
  resultRow(s, M + 0.25, 3.67, 5.8, 'Evaluation of Comparative Efficacy of Ashwagandha (Withania somnifera)…', '0.786', 0.786, false);
  resultRow(s, M + 0.25, 4.34, 5.8, 'Parasomnia, Acute Confusion, and Transient Amnesia Temporally As…', '0.775', 0.775, false);
  resultRow(s, M + 0.25, 5.01, 5.8, 'An alternative treatment for anxiety: a systematic review…', '0.769', 0.769, false);

  const why = [
    ['384 numbers', 'per record, capturing what the paper is about — placed by the same model that now places the question'],
    ['Cosine similarity', 'across all 11,442 vectors, so the whole collection is reachable at once, not the first page of it'],
    ['Words you never typed', 'these hits are about anxiety and Withania somnifera — found by meaning, not by keyword'],
  ];
  why.forEach(([n, label], i) => {
    const y = 2.5 + i * 1.3;
    s.addText(n, { x: M + 7.0, y, w: 5.6, h: 0.42, fontSize: 20, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(label, { x: M + 7.0, y: y + 0.44, w: 5.6, h: 0.75, fontSize: 13.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('Nothing of this size is ever downloaded to a browser: the vectors stay on our servers, and only the answer comes back.',
    { x: M, y: 6.05, w: 11.6, h: 0.5, fontSize: 14, fontFace: BODY_FONT, color: ACCENT, margin: 0 });
  slideNumber(s, 4);
}

// ── 5. Ask AI: a question answered from the records ────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'ASK AI', 'A question answered from the records — and nothing else');

  browser(s, M, 1.95, 7.6, 4.55);
  searchField(s, M + 0.25, 2.1, 7.1, 'What does the collection say about Ashwagandha and stress?', '');

  // The answer, with the citations it carries drawn as chips.
  s.addText(
    'The collection includes one completed clinical trial, a review article, a trial protocol, and further reports. The completed trial found a standardized root extract alleviated stress and anxiety…',
    { x: M + 0.25, y: 2.68, w: 6.9, h: 1.0, fontSize: 13, fontFace: BODY_FONT, color: INK, margin: 0 },
  );
  [1, 2, 3].forEach((n, i) => citeChip(s, M + 0.3 + i * 0.36, 3.72, n));
  s.addText('every sentence carries its source', { x: M + 1.45, y: 3.7, w: 5.6, h: 0.3, fontSize: 11.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  s.addText('SOURCES', { x: M + 0.25, y: 4.12, w: 3.0, h: 0.24, fontSize: 9, fontFace: BODY_FONT, color: MUTED, bold: true, charSpacing: 2, margin: 0 });
  resultRow(s, M + 0.25, 4.4, 7.1, 'A standardized Ashwagandha root extract alleviates stress…', '2024 · full abstract', null, true);
  resultRow(s, M + 0.25, 5.05, 5.0 - 0.0, 'Evaluation of Comparative Efficacy of Ashwagandha…', 'full abstract', null, false);

  // The mechanism, in four steps, drawn beside the panel.
  const steps = [
    ['1', 'The question is placed', 'same 384 dimensions every record was placed by'],
    ['2', 'The six nearest are retrieved', 'scored by cosine similarity over 11,442 vectors'],
    ['3', 'A 550-billion-parameter model is handed those six', 'full abstracts, and told: use nothing else'],
    ['4', 'The answer carries [1] [2] [3]', 'click one and you land on the paper it came from'],
  ];
  steps.forEach(([n, head, body], i) => {
    const y = 2.1 + i * 1.12;
    citeChip(s, M + 7.95, y + 0.04, n, 0.3);
    s.addText(head, { x: M + 8.35, y, w: 4.25, h: 0.5, fontSize: 14, fontFace: BODY_FONT, color: INK, bold: true, margin: 0 });
    s.addText(body, { x: M + 8.35, y: y + 0.36, w: 4.25, h: 0.62, fontSize: 12, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('If the six records cannot answer it, the panel says so. It never fills the gap from general knowledge, and it never gives medical advice.',
    { x: M, y: 6.6, w: 7.6, h: 0.5, fontSize: 13, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
  slideNumber(s, 5);
}

// ── 6. The console ─────────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE CONSOLE', 'One page where a library this size is shaped');
  s.addText('Signed in, and none of it is automatic.',
    { x: M, y: 1.62, w: 11.5, h: 0.4, fontSize: 17, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  browser(s, M, 2.15, 8.2, 4.62);
  // Tabs, as the console draws them.
  ['Search & pin', 'People & roles', 'Audit trail', 'Stack status', 'Carousel counts'].forEach((t, i) => {
    const active = i === 0;
    rounded(s, M + 0.2 + i * 1.58, 2.62, 1.48, 0.32, active ? PRIMARY : PAPER, { line: { color: 'C9D6D6', width: 0.75 } });
    s.addText(t, { x: M + 0.2 + i * 1.58, y: 2.68, w: 1.48, h: 0.22, fontSize: 8.5, fontFace: BODY_FONT, color: active ? PAPER : MUTED, bold: active, align: 'center', margin: 0 });
  });

  searchField(s, M + 0.2, 3.06, 4.2, 'panchakarma', 'Search by title, author, tag or abstract…');
  // The theme select and the two toggles, drawn.
  rounded(s, M + 4.55, 3.06, 1.55, 0.42, PAPER, { line: { color: 'C9D6D6', width: 1 } });
  s.addText('Not categorised yet…  ⌄', { x: M + 4.62, y: 3.14, w: 1.45, h: 0.26, fontSize: 9.5, fontFace: BODY_FONT, color: INK, margin: 0 });
  button(s, M + 6.25, 3.06, 1.05, 0.42, 'All of Zotero', 'ghost');

  s.addText('Searching all of Zotero — 49,900 records', { x: M + 0.2, y: 3.56, w: 5.0, h: 0.24, fontSize: 9.5, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText('1 found — none of these are in the synced collection.', { x: M + 5.3, y: 3.56, w: 2.9, h: 0.24, fontSize: 9.5, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });

  // The found record, with the promotion action an uncategorised row carries.
  rounded(s, M + 0.2, 3.88, 7.8, 1.35, PAPER, { line: { color: ACCENT, width: 1 } });
  s.addText('Not categorised', { x: M + 0.35, y: 3.99, w: 1.6, h: 0.22, fontSize: 8, fontFace: BODY_FONT, color: ACCENT, bold: true, charSpacing: 1, margin: 0 });
  s.addText('Uncatalogised notes on Panchakarma scheduling', { x: M + 1.95, y: 3.97, w: 5.9, h: 0.3, fontSize: 12.5, fontFace: BODY_FONT, color: INK, bold: true, margin: 0 });
  s.addText('Zotero · 1999 · never filed into a theme folder', { x: M + 0.35, y: 4.31, w: 5.5, h: 0.24, fontSize: 10, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  button(s, M + 0.35, 4.63, 2.5, 0.42, 'Promote to the collection', 'copper');
  s.addText('copies the record into our store — Zotero is never written to', { x: M + 3.0, y: 4.71, w: 4.9, h: 0.26, fontSize: 9.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  // A record that is already in the collection, with its normal actions.
  rounded(s, M + 0.2, 5.35, 7.8, 1.35, PAPER, { line: { color: 'E1E8E8', width: 0.75 } });
  s.addText('A glimpse of Ayurveda – the forgotten history', { x: M + 0.35, y: 5.46, w: 5.4, h: 0.3, fontSize: 12.5, fontFace: BODY_FONT, color: INK, bold: true, margin: 0 });
  s.addText('Valiathan · 2003 · synced collection', { x: M + 0.35, y: 5.8, w: 5.4, h: 0.24, fontSize: 10, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  button(s, M + 0.35, 6.1, 1.15, 0.4, 'Pin', 'primary');
  button(s, M + 1.65, 6.1, 1.15, 0.4, 'Edit', 'ghost');

  const jobs = [
    ['Find', 'the whole library, including records nobody has ever organised'],
    ['Promote', 'one click copies an unfiled record into our own store'],
    ['Pin & date', 'which carousel, and whether it is posted now or held'],
    ['Ask', 'the AI about a record, with its sources named'],
  ];
  jobs.forEach(([n, label], i) => {
    const y = 2.35 + i * 1.05;
    s.addText(n, { x: M + 9.05, y, w: 3.6, h: 0.34, fontSize: 16, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(label, { x: M + 9.05, y: y + 0.34, w: 3.6, h: 0.6, fontSize: 12, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('The “Editor reviewed” tag is earned by an editor reading it. Never on by default.',
    { x: M, y: 6.75, w: 11.5, h: 0.4, fontSize: 13, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 6);
}

// ── 7. The pipeline ───────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE PIPELINE', 'Where 49,900 records become a library');
  s.addText('One collection, four stages, and only one of them is ever changed by hand.',
    { x: M, y: 1.62, w: 11.5, h: 0.4, fontSize: 17, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  const COL = 2.72, GAP = 0.46, TOP = 2.25, BOXH = 2.5;
  const x1 = M, x2 = M + COL + GAP, x3 = M + 2 * (COL + GAP), x4 = M + 3 * (COL + GAP);

  stage(s, x1, TOP, COL, BOXH, 'Zotero', '49,900', 'The team’s own library. Read-only: nothing we do ever writes back to it.', PAPER, { line: { color: PRIMARY, width: 1.5 } });
  flowArrow(s, x1 + COL + 0.02, TOP + 1.08);

  stage(s, x2, TOP, COL, BOXH, 'The nightly copy', '11,399', '12,505 rows pulled from the theme folders, 44.4 MB, merged down once duplicate keys are removed. Only what changed is re-read.', TINT);
  flowArrow(s, x2 + COL + 0.02, TOP + 1.08);

  stage(s, x3, TOP, COL, 1.18, 'The word list', '6.6 MB', 'Titles, authors, abstracts — scored on the reader’s device.', TINT);
  stage(s, x3, TOP + 1.32, COL, 1.18, 'The vectors', '11,442', '384 dimensions each, compared by cosine similarity on our servers.', TINT);
  flowArrow(s, x3 + COL + 0.02, TOP + 1.08);

  stage(s, x4, TOP, COL, BOXH, 'The library', '1,038', 'Archive pages generated from the collection, spanning 1843 to 2027 — plus the home page and Ask AI, all from the same records.', PAPER, { line: { color: PRIMARY, width: 1.5 } });

  s.addText('38,501 of those 49,900 items sit outside the theme folders. A curator reaches them from the console, promotes one, and places it — the collection grows without the source ever being touched.',
    { x: M, y: H - 1.1, w: 11.5, h: 0.7, fontSize: 15, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
  slideNumber(s, 7);
}

// ── 8. Security ────────────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'SECURITY', 'Built to refuse, and tested by being attacked');

  const rows = [
    ['Prompts cannot be hijacked', 'A record’s abstract is third-party text, so it is fenced in <untrusted> blocks and screened before the model is ever called. Five injection attempts against the live endpoint were refused with HTTP 400 — including instruction override, delimiter escape, and zero-width-character obfuscation.'],
    ['Passwords are stored slowly', 'PBKDF2-SHA256, 100,000 iterations, a different salt per user. A wrong guess costs a thousand times more than a right one, which is what makes guessing impractical.'],
    ['Sessions expire, and guesses are capped', 'Tokens are HMAC-SHA256 signed and expire after twelve hours. Five failed attempts lock one email for fifteen minutes.'],
    ['Keys never reach the browser', 'The Zotero, vector and model credentials stay server-side; the only thing a visitor’s device holds is the public index.'],
    ['Roles are enforced server-side', 'Curators write, viewers read, administrators add people — checked on every request, not hidden in the interface.'],
    ['The source cannot be damaged', 'Zotero is read-only on this key. Everything the site changes lives in its own database, and every change records who made it.'],
  ];
  rows.forEach(([head, body], i) => {
    const x = M + (i % 2) * 6.2;
    const y = 1.95 + Math.floor(i / 2) * 1.62;
    s.addText(head, { x, y, w: 5.9, h: 0.36, fontSize: 17, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(body, { x, y: y + 0.38, w: 5.9, h: 1.1, fontSize: 12.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('And every route that spends upstream quota has a per-identity ceiling, so one stuck client cannot take Ask AI down for everyone else.',
    { x: M, y: 6.62, w: 11.5, h: 0.5, fontSize: 14, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
  slideNumber(s, 8);
}

// ── 9. Overnight, unaided ─────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'OVERNIGHT, UNAIDED', 'Two jobs run while everyone sleeps');

  const runs = [
    ['03:00', 'Re-read the collection', 'Asks Zotero which of the 49,900 items have changed, and re-places only those — the delta, not the whole library.'],
    ['03:30', 'Pull the day’s changes', 'Updates the database, rebuilds the 6.6 MB word list, re-places the changed records in the vector index, and rebuilds the 1,038 pages.'],
  ];
  runs.forEach(([time, head, body], i) => {
    const y = 2.05 + i * 1.8;
    s.addText(time, { x: M, y, w: 1.4, h: 0.6, fontSize: 28, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(head, { x: M + 1.6, y: y + 0.05, w: 4.2, h: 0.5, fontSize: 20, fontFace: BODY_FONT, color: INK, bold: true, margin: 0 });
    s.addText(body, { x: M + 1.6, y: y + 0.6, w: 10.3, h: 0.95, fontSize: 15, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('One honest footnote: the second job is set thirty minutes after the first, though the first reads what the second writes. It is written down and not yet fixed.',
    { x: M, y: H - 1.35, w: 11.5, h: 0.7, fontSize: 15, fontFace: BODY_FONT, color: ACCENT, margin: 0 });
  slideNumber(s, 9);
}

// ── 10. Watching it ───────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'KEEPING AN EYE ON IT', 'Six checks, and a history');

  const checks = [
    ['The database', 'How many records, pins and dated posts'],
    ['The word list', 'Present, and its size'],
    ['The vector index', 'How many vectors are placed'],
    ['Embedding', 'Works, and returns 384 dimensions'],
    ['Answering', 'The 550-billion-parameter model responds'],
    ['Last night', 'Whether the overnight job ran'],
  ];
  checks.forEach(([name, detail], i) => {
    const x = M + (i % 3) * 4.05;
    const y = 2.05 + Math.floor(i / 3) * 1.5;
    s.addText(name, { x, y: y + 0.35, w: 3.8, h: 0.4, fontSize: 18, fontFace: BODY_FONT, color: INK, bold: true, align: 'center', margin: 0 });
    s.addText(detail, { x, y: y + 0.78, w: 3.8, h: 0.5, fontSize: 13, fontFace: BODY_FONT, color: MUTED, align: 'center', margin: 0 });
    s.addShape(pres.shapes.OVAL, { x: x + 1.7, y, w: 0.4, h: 0.4, fill: { color: PRIMARY } });
  });

  s.addText('“Check & record” keeps every result, so the board answers the question that matters: is this better or worse than last time.',
    { x: M, y: H - 1.3, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 10);
}

// ── 11. Closing ───────────────────────────────────────────────────
{
  const s = pres.addSlide();
  s.background = { color: DARK };
  s.addText('49,900 records.', { x: M, y: 2.2, w: W - 2 * M, h: 1.2, fontSize: 50, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText('Every night, unaided.', { x: M, y: 3.35, w: W - 2 * M, h: 1.2, fontSize: 50, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
  s.addText('The technology makes a century of Ayurvedic scholarship findable. A person still chooses what you see first.',
    { x: M, y: 5.0, w: 10.6, h: 1.0, fontSize: 20, fontFace: BODY_FONT, color: 'BFD8D8', margin: 0 });
}

pres.writeFile({ fileName: 'D:/Kimi/Zcode-SSG-library/prototype/zcode-library/docs/GOAL-how-it-works.pptx' })
  .then(() => console.log('deck written'))
  .catch((e) => { console.error(e); process.exit(1); });