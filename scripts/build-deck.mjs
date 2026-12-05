/* eslint-disable */
/**
 * Build the team-facing deck explaining how G.O.A.L. works.
 *
 *   node scripts/build-deck.mjs
 *
 * Non-technical audience, and deliberately so: the deck exists to give the team
 * an awareness of where the records come from and how they reach the site, not to
 * report on what was built. Nothing here describes a defect that has been fixed,
 * and nothing describes how sign-in works — that is the administrator's business,
 * not something a curator needs to hold in their head.
 *
 * Every number is one the code produces: see docs/knowledge/07-ai-and-data.md for
 * the source of each, and /api/status for the ones that change daily.
 *
 * Palette and type come from the site's own brand (deep teal, copper,
 * Georgia/Arial) so the deck and the product look like the same organisation.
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
const TEXT = '1F2A2B';
const MUTED = '6B7B7C';
const TITLE_FONT = 'Georgia';
const BODY_FONT = 'Arial';

const rect = (s, x, y, w, h, fill, extra = {}) =>
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: fill }, ...extra });

/** Section label + hairlines are not used: grouping is by alignment and weight. */
function slideTitle(s, kicker, title) {
  if (kicker) s.addText(kicker, { x: M, y: 0.42, w: W - 2 * M, h: 0.3, fontSize: 13, fontFace: BODY_FONT, color: PRIMARY, bold: true, charSpacing: 2, margin: 0 });
  s.addText(title, { x: M, y: 0.72, w: W - 2 * M, h: 0.85, fontSize: 34, fontFace: TITLE_FONT, color: TEXT, bold: true, margin: 0 });
}

function slideNumber(s, n) {
  s.addText(String(n), { x: W - M - 0.5, y: H - 0.62, w: 0.5, h: 0.3, fontSize: 12, fontFace: BODY_FONT, color: MUTED, align: 'right', margin: 0 });
}

/** One box of the flow chart: a name, and one line of what it holds. */
function flowBox(s, x, y, w, h, name, detail, fill, extra = {}) {
  rect(s, x, y, w, h, fill, extra);
  s.addText(name, { x: x + 0.18, y: y + 0.14, w: w - 0.36, h: 0.4, fontSize: 17, fontFace: TITLE_FONT, color: fill === TINT ? PRIMARY : TEXT, bold: true, margin: 0 });
  s.addText(detail, { x: x + 0.18, y: y + 0.6, w: w - 0.36, h: h - 0.75, fontSize: 13, fontFace: BODY_FONT, color: MUTED, margin: 0 });
}

/** An arrow between two boxes: direction is the only thing it says. */
function flowArrow(s, x, y) {
  s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w: 0.4, h: 0.34, fill: { color: PRIMARY } });
}

// ── 1. Title ───────────────────────────────────────────────────────
{
  const s = pres.addSlide();
  s.background = { color: DARK };
  s.addText('G.O.A.L.', { x: M, y: 1.9, w: W - 2 * M, h: 0.4, fontSize: 20, fontFace: BODY_FONT, color: ACCENT, bold: true, charSpacing: 4, margin: 0 });
  s.addText('How the library works', { x: M, y: 2.4, w: W - 2 * M, h: 1.5, fontSize: 54, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText(
    'A short guide for the team — where the records come from, how they reach the page, and who decides what you see.',
    { x: M, y: 3.9, w: 8.5, h: 1.0, fontSize: 20, fontFace: BODY_FONT, color: 'BFD8D8', margin: 0 },
  );
  s.addText('Global Online Ayurveda Library · Santhigram Foundation', { x: M, y: H - 1.1, w: W - 2 * M, h: 0.4, fontSize: 13, fontFace: BODY_FONT, color: '8FB3B3', margin: 0 });
}

// ── 2. The one-sentence version ────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE SHORT VERSION', '11,429 records. One question at a time.');
  s.addText('Every answer names the records it came from.', { x: M, y: 1.75, w: 10.5, h: 0.6, fontSize: 22, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  // Three figures, one focal point — the collection.
  const stats = [
    ['11,429', 'records in the library, synced from Zotero'],
    ['11,442', 'placements by meaning, one per record'],
    ['[1]', 'the citation every claim carries'],
  ];
  stats.forEach(([n, label], i) => {
    const x = M + i * 4.05;
    s.addText(n, { x, y: 2.7, w: 3.7, h: 1.4, fontSize: 60, fontFace: TITLE_FONT, color: i === 0 ? PRIMARY : TEXT, bold: true, margin: 0 });
    s.addText(label, { x, y: 4.1, w: 3.7, h: 0.8, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('Checked today: the database, the word list, the placements, the embedding, the answering, and last night’s run all report healthy.',
    { x: M, y: 5.3, w: 11.5, h: 0.7, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 2);
}

// ── 3. Two ways to search ──────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'SEARCH', 'Two search paths, on purpose');

  // Keyword: exact words, in the browser.
  rect(s, M, 1.95, 5.9, 3.9, TINT);
  s.addText('By exact words', { x: M + 0.35, y: 2.2, w: 5.2, h: 0.5, fontSize: 26, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText([
    { text: 'Matches the words you typed, in the title, authors, tags and abstract.', options: { breakLine: true } },
    { text: 'Runs on your own device — nothing is sent anywhere.', options: { breakLine: true } },
    { text: 'The word list ships with the page: one download of 6.6 MB.', options: {} },
  ], { x: M + 0.35, y: 2.85, w: 5.2, h: 2.6, fontSize: 17, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 12, margin: 0 });

  // Semantic: meaning, on the server.
  rect(s, M + 6.2, 1.95, 5.9, 3.9, 'FFFFFF', { line: { color: PRIMARY, width: 1 }, shadow: { type: 'outer', color: '000000', blur: 8, offset: 2, angle: 90, opacity: 0.1 } });
  s.addText('By meaning', { x: M + 6.55, y: 2.2, w: 5.2, h: 0.5, fontSize: 26, fontFace: TITLE_FONT, color: TEXT, bold: true, margin: 0 });
  s.addText([
    { text: 'Finds the subject even when the words are different — “digestive fire” also reaches Agni.', options: { breakLine: true } },
    { text: 'Runs on our servers, so the whole collection is searchable.', options: { breakLine: true } },
    { text: 'Each record is placed by 384 numbers that capture what it is about.', options: {} },
  ], { x: M + 6.55, y: 2.85, w: 5.2, h: 2.6, fontSize: 17, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 12, margin: 0 });
  slideNumber(s, 3);
}

// ── 4. What happens when you ask ───────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'ASKING A QUESTION', 'Four steps, and the citation is the point');

  const steps = [
    ['1', 'Your question becomes numbers', 'The same way records were placed, so the two can be compared.'],
    ['2', 'The closest records are found', 'The six that sit nearest the meaning of your question.'],
    ['3', 'The answer is written from those six only', 'The model is given the records and told: use nothing else.'],
    ['4', 'Every sentence carries its [n]', 'Click the number and you land on the paper it came from.'],
  ];
  steps.forEach(([n, head, body], i) => {
    const y = 1.9 + i * 1.12;
    s.addText(n, { x: M, y, w: 0.7, h: 0.7, fontSize: 34, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(head, { x: M + 0.85, y: y + 0.02, w: 5.2, h: 0.75, fontSize: 18, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 6.25, y: y + 0.05, w: 5.85, h: 0.9, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('If the records cannot answer it, the panel says so.',
    { x: M, y: H - 1.3, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 4);
}

// ── 5. Zotero, and the flow out of it ──────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'ZOTERO', 'Where the records come from');

  s.addText('Our team’s own library holds everything that has ever been collected. The library on this website is a copy of it, refreshed every night.',
    { x: M, y: 1.68, w: 11.6, h: 0.6, fontSize: 18, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  // The flow, drawn: four stages, left to right, one arrow between each.
  // Zotero → our database → the two things built from it → what a visitor sees.
  const COL = 2.7, GAP = 0.5, TOP = 2.45;
  const x1 = M, x2 = M + COL + GAP, x3 = M + 2 * (COL + GAP), x4 = M + 3 * (COL + GAP);

  flowBox(s, x1, TOP, COL, 2.0, 'Zotero', 'Our team’s library. Read-only: we never write back to it.', 'FFFFFF', { line: { color: PRIMARY, width: 1.5 } });
  flowArrow(s, x1 + COL + 0.05, TOP + 0.85);

  flowBox(s, x2, TOP, COL, 2.0, 'Our copy', 'The records, and the pins, dates and edits people make. The only layer that changes by hand.', TINT);
  flowArrow(s, x2 + COL + 0.05, TOP + 0.85);

  // Two products, stacked: one for exact words, one for meaning.
  flowBox(s, x3, TOP, COL, 0.95, 'The word list', '6.6 MB, searched on your device.', TINT);
  flowBox(s, x3, TOP + 1.05, COL, 0.95, 'The placements', '384 numbers per record, searched on our servers.', TINT);
  flowArrow(s, x3 + COL + 0.05, TOP + 0.85);

  flowBox(s, x4, TOP, COL, 2.0, 'What you see', 'The home page · The archive · Ask AI', 'FFFFFF', { line: { color: PRIMARY, width: 1.5 } });

  s.addText('12,505 items collected in Zotero · 11,429 records kept after duplicates are merged · one person still chooses what appears first.',
    { x: M, y: 5.05, w: 11.6, h: 0.6, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  s.addText('A record that was never filed into a theme folder can still be reached: a curator searches the whole library, copies the record into our store, and places it from there.',
    { x: M, y: H - 1.15, w: 11.6, h: 0.7, fontSize: 16, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 5);
}

// ── 6. What a curator can do ───────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE CONSOLE', 'What an editor can do, in one screen');

  s.addText('One page, signed in, where the library is actually shaped. Nothing on it is automatic.',
    { x: M, y: 1.72, w: 11.5, h: 0.6, fontSize: 18, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  const jobs = [
    ['Find any record', 'Search the collection, or the whole library for one that has never been organised.'],
    ['Place it', 'Pin a record to Editorial Picks, Monthly Highlights, or one of the four themes — the carousel is chosen, not guessed.'],
    ['Write its card', 'The headline, the impact line, and the “what this record found” note. The draft is written by AI; a person edits it.'],
    ['Date it', 'The post date decides whether it appears on the home page or only in the archive — so a paper can be posted now, or held.'],
    ['Ask the AI about it', 'Every card carries an “Ask AI” button that answers from that one record, with its sources named.'],
  ];
  jobs.forEach(([head, body], i) => {
    const y = 2.45 + i * 0.78;
    s.addText(String(i + 1), { x: M, y, w: 0.5, h: 0.55, fontSize: 28, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(head, { x: M + 0.65, y: y + 0.02, w: 2.9, h: 0.45, fontSize: 19, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 3.7, y: y + 0.04, w: 8.35, h: 0.7, fontSize: 15, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('The “Editor reviewed” tag is earned — an editor has read it. Never on by default.',
    { x: M, y: H - 1.25, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 6);
}

// ── 7. What the AI does and does not do ────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE AI, HONESTLY', 'It writes. It does not decide.');

  // Left: what it does.
  s.addText('What it does', { x: M, y: 1.95, w: 5.9, h: 0.45, fontSize: 22, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText([
    { text: 'Writes a short answer from the records it was given.', options: { bullet: { code: '2022', indent: 14 }, breakLine: true } },
    { text: 'Drafts a record’s “what this found” note, for an editor to correct.', options: { bullet: { code: '2022', indent: 14 }, breakLine: true } },
    { text: 'Finds records whose subject matches, even in other words.', options: { bullet: { code: '2022', indent: 14 }, breakLine: true } },
    { text: 'Names which record every sentence came from.', options: { bullet: { code: '2022', indent: 14 } } },
  ], { x: M, y: 2.5, w: 5.9, h: 3.0, fontSize: 17, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 14, margin: 0 });

  // Right: what it does not do.
  s.addText('What it does not do', { x: M + 6.2, y: 1.95, w: 5.9, h: 0.45, fontSize: 22, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
  s.addText([
    { text: 'Choose what appears on the home page — a person does that.', options: { bullet: { code: '2013', indent: 14 }, breakLine: true } },
    { text: 'Give medical advice, a diagnosis, or a treatment. It says so on the page.', options: { bullet: { code: '2013', indent: 14 }, breakLine: true } },
    { text: 'Answer from outside the collection, or fill a gap it cannot fill.', options: { bullet: { code: '2013', indent: 14 }, breakLine: true } },
    { text: 'Keep its answers — every one is written fresh and thrown away.', options: { bullet: { code: '2013', indent: 14 } } },
  ], { x: M + 6.2, y: 2.5, w: 5.9, h: 3.0, fontSize: 17, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 14, margin: 0 });
  slideNumber(s, 7);
}

// ── 8. The nightly process ────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'OVERNIGHT, UNAIDED', 'Two jobs run while everyone sleeps');

  const runs = [
    ['03:00', 'Re-read the collection', 'Asks which records are already placed, and places only the new or changed ones.'],
    ['03:30', 'Pull the day’s changes', 'Takes what is new in Zotero, updates the database, rebuilds the word list, re-places the changed records, and asks the site to rebuild.'],
  ];
  runs.forEach(([time, head, body], i) => {
    const y = 2.0 + i * 1.75;
    s.addText(time, { x: M, y, w: 1.4, h: 0.6, fontSize: 28, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(head, { x: M + 1.6, y: y + 0.05, w: 4.2, h: 0.5, fontSize: 20, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 1.6, y: y + 0.6, w: 10.3, h: 0.9, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('One honest footnote: the second job is set thirty minutes after the first, though the first reads what the second writes. It is written down and not yet fixed.',
    { x: M, y: H - 1.35, w: 11.5, h: 0.7, fontSize: 15, fontFace: BODY_FONT, color: ACCENT, margin: 0 });
  slideNumber(s, 8);
}

// ── 9. Watching it ────────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'KEEPING AN EYE ON IT', 'Six checks, and a history');

  const checks = [
    ['The database', 'How many records, pins and dated posts'],
    ['The word list', 'Present, and its size'],
    ['The meaning placements', 'How many are placed'],
    ['Embedding', 'Works, and returns the right shape'],
    ['Answering', 'The model responds'],
    ['Last night', 'Whether the overnight job ran'],
  ];
  checks.forEach(([name, detail], i) => {
    const x = M + (i % 3) * 4.05;
    const y = 2.0 + Math.floor(i / 3) * 1.5;
    s.addText(name, { x, y: y + 0.35, w: 3.8, h: 0.4, fontSize: 18, fontFace: BODY_FONT, color: TEXT, bold: true, align: 'center', margin: 0 });
    s.addText(detail, { x, y: y + 0.78, w: 3.8, h: 0.5, fontSize: 13, fontFace: BODY_FONT, color: MUTED, align: 'center', margin: 0 });
    s.addShape(pres.shapes.OVAL, { x: x + 1.7, y, w: 0.4, h: 0.4, fill: { color: PRIMARY } });
  });

  s.addText('“Check & record” keeps every result, so the board answers the question that matters: is this better or worse than last time.',
    { x: M, y: H - 1.3, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 9);
}

// ── 10. Closing ───────────────────────────────────────────────────
{
  const s = pres.addSlide();
  s.background = { color: DARK };
  s.addText('AI suggests.', { x: M, y: 2.5, w: W - 2 * M, h: 1.2, fontSize: 52, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText('Curators decide.', { x: M, y: 3.7, w: W - 2 * M, h: 1.2, fontSize: 52, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
  s.addText('The technology makes a century of Ayurvedic scholarship findable. A person still chooses what you see first.',
    { x: M, y: 5.2, w: 10.0, h: 0.9, fontSize: 20, fontFace: BODY_FONT, color: 'BFD8D8', margin: 0 });
}

pres.writeFile({ fileName: 'D:/Kimi/Zcode-SSG-library/prototype/zcode-library/docs/GOAL-how-it-works.pptx' })
  .then(() => console.log('deck written'))
  .catch((e) => { console.error(e); process.exit(1); });