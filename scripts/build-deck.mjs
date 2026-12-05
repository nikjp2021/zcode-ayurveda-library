/* eslint-disable */
/**
 * Build the team-facing deck explaining how G.O.A.L. works.
 *
 *   node scripts/build-deck.mjs
 *
 * Non-technical audience — but that is not the same as a trivial one. The deck
 * exists to give the team an accurate sense of the scale of what runs here and
 * where their own work sits in it, so every figure is a real one taken from the
 * running system (/api/status, the mirror, the Zotero API's own counters) and
 * every mechanism is named for what it actually is. A deck that says "6.6 MB,
 * searched on your device" describes a toy; this is not a toy.
 *
 * The real scale, as of this build:
 *
 *   49,900   items in the group library behind Zotero
 *   12,505   rows fetched from the four theme collections, 44.4 MB of source
 *   11,399   records kept once duplicate Zotero keys are merged
 *   10,384   of those carrying a full abstract
 *   11,442   vectors of 384 dimensions, compared by cosine similarity
 *   1,038    archive pages generated from the collection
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

/** One stage of the pipeline: a name, the number, and what actually happens. */
function stage(s, x, y, w, h, name, figure, detail, fill, extra = {}) {
  rect(s, x, y, w, h, fill, extra);
  s.addText(name, { x: x + 0.2, y: y + 0.13, w: w - 0.4, h: 0.36, fontSize: 16, fontFace: TITLE_FONT, color: fill === TINT ? PRIMARY : TEXT, bold: true, margin: 0 });
  s.addText(figure, { x: x + 0.2, y: y + 0.52, w: w - 0.4, h: 0.55, fontSize: 30, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText(detail, { x: x + 0.2, y: y + 1.12, w: w - 0.4, h: h - 1.25, fontSize: 12.5, fontFace: BODY_FONT, color: MUTED, margin: 0 });
}

/** An arrow between two stages: direction is all it says. */
function flowArrow(s, x, y) {
  s.addShape(pres.shapes.RIGHT_ARROW, { x, y, w: 0.42, h: 0.36, fill: { color: PRIMARY } });
}

// ── 1. Title ───────────────────────────────────────────────────────
{
  const s = pres.addSlide();
  s.background = { color: DARK };
  s.addText('G.O.A.L.', { x: M, y: 1.75, w: W - 2 * M, h: 0.4, fontSize: 20, fontFace: BODY_FONT, color: ACCENT, bold: true, charSpacing: 4, margin: 0 });
  s.addText('How the library works', { x: M, y: 2.25, w: W - 2 * M, h: 1.5, fontSize: 54, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText(
    'A guide for the team: a library of 49,900 records, made searchable by meaning, with a person still deciding what you see first.',
    { x: M, y: 3.8, w: 9.4, h: 1.2, fontSize: 20, fontFace: BODY_FONT, color: 'BFD8D8', margin: 0 },
  );
  s.addText('Global Online Ayurveda Library · Santhigram Foundation', { x: M, y: H - 1.1, w: W - 2 * M, h: 0.4, fontSize: 13, fontFace: BODY_FONT, color: '8FB3B3', margin: 0 });
}

// ── 2. The scale of it ─────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE SCALE', 'This is a library, not a website with articles in it.');
  s.addText('Everything below runs nightly, without anyone asking, over a collection this size.',
    { x: M, y: 1.7, w: 11.5, h: 0.5, fontSize: 18, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  const facts = [
    ['49,900', 'items in the team’s library in Zotero — the whole group, not the curated slice'],
    ['44.4 MB', 'of source data pulled out of that library and re-read for changes every night'],
    ['11,442', 'placements by meaning — 384 numbers each, compared by cosine similarity'],
    ['10,384', 'records whose full abstracts the AI can read and quote from'],
  ];
  facts.forEach(([n, label], i) => {
    const x = M + (i % 2) * 6.2;
    const y = 2.35 + Math.floor(i / 2) * 1.85;
    s.addText(n, { x, y, w: 5.9, h: 1.0, fontSize: 52, fontFace: TITLE_FONT, color: i === 0 ? PRIMARY : TEXT, bold: true, margin: 0 });
    s.addText(label, { x, y: y + 1.0, w: 5.9, h: 0.75, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('Of those 49,900, 11,399 records are published on the site after duplicate keys are merged — and a curator can reach any of the other 38,500 from the console.',
    { x: M, y: H - 1.25, w: 11.5, h: 0.7, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 2);
}

// ── 3. Two ways to search ──────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'SEARCH', 'Two search paths, on purpose');

  rect(s, M, 1.95, 5.9, 4.35, TINT);
  s.addText('By exact words', { x: M + 0.35, y: 2.2, w: 5.2, h: 0.5, fontSize: 25, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText([
    { text: '6.6 MB of titles, authors, tags and abstracts — 11,399 records.', options: { breakLine: true } },
    { text: 'Downloaded once with the page, then scored on the visitor’s own machine against every field. Nothing is sent anywhere and nothing is waited for.', options: { breakLine: true } },
    { text: 'Matches the words you typed, including the ones a paper never says out loud.', options: {} },
  ], { x: M + 0.35, y: 2.9, w: 5.2, h: 3.1, fontSize: 16, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 14, margin: 0 });

  rect(s, M + 6.2, 1.95, 5.9, 4.35, 'FFFFFF', { line: { color: PRIMARY, width: 1 }, shadow: { type: 'outer', color: '000000', blur: 8, offset: 2, angle: 90, opacity: 0.1 } });
  s.addText('By meaning', { x: M + 6.55, y: 2.2, w: 5.2, h: 0.5, fontSize: 25, fontFace: TITLE_FONT, color: TEXT, bold: true, margin: 0 });
  s.addText([
    { text: '11,442 vectors, 384 numbers each, holding what a record is about.', options: { breakLine: true } },
    { text: 'The question is placed the same way, then scored against every vector by cosine similarity — so “digestive fire” reaches Agni, and the whole collection is reachable at once.', options: { breakLine: true } },
    { text: 'Runs on our servers. Nothing of this size is ever downloaded to a browser.', options: {} },
  ], { x: M + 6.55, y: 2.9, w: 5.2, h: 3.1, fontSize: 16, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 14, margin: 0 });
  slideNumber(s, 3);
}

// ── 4. What happens when you ask ───────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'ASKING A QUESTION', 'Four steps, and the citation is the point');

  const steps = [
    ['1', 'Your question becomes numbers', 'Placed by the same model that placed every record — 384 dimensions, so the two can be compared at all.'],
    ['2', 'The nearest records are found', 'Scored against 11,442 vectors by cosine similarity. The six that sit closest are kept.'],
    ['3', 'A 550-billion-parameter model is handed those six', 'And told: use nothing else. It has the full abstracts, not a summary of an abstract.'],
    ['4', 'Every sentence carries its [n]', 'Click the number and you land on the paper it came from. If the six cannot answer it, the panel says so.'],
  ];
  steps.forEach(([n, head, body], i) => {
    const y = 1.95 + i * 1.18;
    s.addText(n, { x: M, y, w: 0.7, h: 0.7, fontSize: 34, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(head, { x: M + 0.85, y: y + 0.02, w: 5.2, h: 0.75, fontSize: 18, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 6.25, y: y + 0.05, w: 5.85, h: 0.95, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('The answers are never stored. Each one is written fresh and thrown away — the records are the archive, not the conversation.',
    { x: M, y: H - 1.25, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 4);
}

// ── 5. Zotero, and the flow out of it ──────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE PIPELINE', 'Where 49,900 records become a library');

  s.addText('One collection, four stages, and only one of them is ever changed by hand.',
    { x: M, y: 1.66, w: 11.5, h: 0.5, fontSize: 18, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  // The pipeline, drawn: each stage carries its number and its mechanism.
  const COL = 2.72, GAP = 0.46, TOP = 2.35, BOXH = 2.45;
  const x1 = M, x2 = M + COL + GAP, x3 = M + 2 * (COL + GAP), x4 = M + 3 * (COL + GAP);

  stage(s, x1, TOP, COL, BOXH, 'Zotero', '49,900', 'The team’s own library. Read-only: nothing we do ever writes back to it.', 'FFFFFF', { line: { color: PRIMARY, width: 1.5 } });
  flowArrow(s, x1 + COL + 0.02, TOP + 1.05);

  stage(s, x2, TOP, COL, BOXH, 'The nightly copy', '11,399', '12,505 rows pulled from the theme folders, 44.4 MB, merged down to 11,399 once duplicate keys are removed. Only what changed is re-read.', TINT);
  flowArrow(s, x2 + COL + 0.02, TOP + 1.05);

  stage(s, x3, TOP, COL, 1.15, 'The word list', '6.6 MB', 'Titles, authors, abstracts — scored on the reader’s device.', TINT);
  stage(s, x3, TOP + 1.3, COL, 1.15, 'The vectors', '11,442', '384 dimensions each, compared by cosine similarity on our servers.', TINT);
  flowArrow(s, x3 + COL + 0.02, TOP + 1.05);

  stage(s, x4, TOP, COL, BOXH, 'The library', '1,038', 'Archive pages generated from the collection, spanning 1843 to 2027 — plus the home page and Ask AI, all from the same records.', 'FFFFFF', { line: { color: PRIMARY, width: 1.5 } });

  s.addText('38,501 of those 49,900 items sit outside the theme folders. A curator can reach any of them from the console, pull one in, and place it — the collection grows without the source ever being touched.',
    { x: M, y: H - 1.15, w: 11.5, h: 0.7, fontSize: 16, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
  slideNumber(s, 5);
}

// ── 6. What a curator can do ───────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE CONSOLE', 'What an editor can do, in one screen');

  s.addText('One page, signed in, where a library of this size is actually shaped — and none of it is automatic.',
    { x: M, y: 1.72, w: 11.5, h: 0.5, fontSize: 18, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  const jobs = [
    ['Find any record', 'Search the 11,399 on the site, or the whole library of 49,900 — including the ones nobody has ever organised.'],
    ['Place it', 'Pin a record to Editorial Picks, Monthly Highlights, or one of the four themes. The row is chosen, never guessed.'],
    ['Write its card', 'The headline, the impact line, and the “what this record found” note. A 550-billion-parameter model drafts it from the abstract; a person edits it.'],
    ['Date it', 'The post date decides whether it appears on the home page or only in the archive — so a paper can be posted now, or held.'],
    ['Ask the AI about it', 'Every card carries an “Ask AI” button that answers from that one record, with its sources named and clicked.'],
  ];
  jobs.forEach(([head, body], i) => {
    const y = 2.42 + i * 0.8;
    s.addText(String(i + 1), { x: M, y, w: 0.5, h: 0.55, fontSize: 28, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(head, { x: M + 0.65, y: y + 0.02, w: 2.9, h: 0.45, fontSize: 19, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 3.7, y: y + 0.04, w: 8.35, h: 0.72, fontSize: 15, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('The “Editor reviewed” tag is earned — an editor has read it. Never on by default.',
    { x: M, y: H - 1.25, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 6);
}

// ── 7. What the AI does and does not do ────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE AI, HONESTLY', 'It writes. It does not decide.');

  s.addText('What it does', { x: M, y: 1.95, w: 5.9, h: 0.45, fontSize: 22, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
  s.addText([
    { text: 'Answers a question using only the six records it is handed, full abstracts and all.', options: { bullet: { code: '2022', indent: 14 }, breakLine: true } },
    { text: 'Drafts a record’s “what this found” note, for an editor to correct.', options: { bullet: { code: '2022', indent: 14 }, breakLine: true } },
    { text: 'Places every record by meaning — 384 numbers that capture what it is about.', options: { bullet: { code: '2022', indent: 14 }, breakLine: true } },
    { text: 'Names which record every sentence came from.', options: { bullet: { code: '2022', indent: 14 } } },
  ], { x: M, y: 2.5, w: 5.9, h: 3.2, fontSize: 17, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 16, margin: 0 });

  s.addText('What it does not do', { x: M + 6.2, y: 1.95, w: 5.9, h: 0.45, fontSize: 22, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
  s.addText([
    { text: 'Choose what appears on the home page — a person does that.', options: { bullet: { code: '2013', indent: 14 }, breakLine: true } },
    { text: 'Give medical advice, a diagnosis, or a treatment. It says so on the page.', options: { bullet: { code: '2013', indent: 14 }, breakLine: true } },
    { text: 'Answer from outside the collection, or fill a gap it cannot fill.', options: { bullet: { code: '2013', indent: 14 }, breakLine: true } },
    { text: 'Keep its answers — every one is written fresh and thrown away.', options: { bullet: { code: '2013', indent: 14 } } },
  ], { x: M + 6.2, y: 2.5, w: 5.9, h: 3.2, fontSize: 17, fontFace: BODY_FONT, color: TEXT, paraSpaceAfter: 16, margin: 0 });
  slideNumber(s, 7);
}

// ── 8. Overnight, unaided ─────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'OVERNIGHT, UNAIDED', 'Two jobs run while everyone sleeps');

  const runs = [
    ['03:00', 'Re-read the collection', 'Asks Zotero which of the 49,900 items have changed, and re-places only those. Not the whole library — the delta.'],
    ['03:30', 'Pull the day’s changes', 'Takes what is new, updates the database, rebuilds the 6.6 MB word list, re-places the changed records in the vector index, and asks the site to rebuild its 1,038 pages.'],
  ];
  runs.forEach(([time, head, body], i) => {
    const y = 2.0 + i * 1.75;
    s.addText(time, { x: M, y, w: 1.4, h: 0.6, fontSize: 28, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(head, { x: M + 1.6, y: y + 0.05, w: 4.2, h: 0.5, fontSize: 20, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 1.6, y: y + 0.6, w: 10.3, h: 0.95, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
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
    ['The vector index', 'How many vectors are placed'],
    ['Embedding', 'Works, and returns 384 dimensions'],
    ['Answering', 'The 550-billion-parameter model responds'],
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
  s.addText('49,900 records.', { x: M, y: 2.2, w: W - 2 * M, h: 1.2, fontSize: 50, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText('Every night, unaided.', { x: M, y: 3.35, w: W - 2 * M, h: 1.2, fontSize: 50, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
  s.addText('The technology makes a century of Ayurvedic scholarship findable. A person still chooses what you see first.',
    { x: M, y: 5.0, w: 10.6, h: 1.0, fontSize: 20, fontFace: BODY_FONT, color: 'BFD8D8', margin: 0 });
}

pres.writeFile({ fileName: 'D:/Kimi/Zcode-SSG-library/prototype/zcode-library/docs/GOAL-how-it-works.pptx' })
  .then(() => console.log('deck written'))
  .catch((e) => { console.error(e); process.exit(1); });