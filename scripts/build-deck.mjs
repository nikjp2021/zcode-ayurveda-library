/* eslint-disable */
/**
 * Build the team-facing deck explaining how G.O.A.L. works.
 *
 *   node scripts/build-deck.mjs
 *
 * Non-technical audience, so every number here is one the code produces — see
 * docs/knowledge/07-ai-and-data.md for the source of each, and /api/status for
 * the ones that change daily. Palette and type come from the site's own brand
 * (deep teal, copper, Georgia/Arial) so the deck and the product look like the
 * same organisation.
 *
 * Updated 2026-12-05 after two changes that a deck of this kind has to carry:
 * an uncategorised record can now be promoted into the collection (slide 6),
 * and sign-in locks an email for fifteen minutes after five failed attempts
 * (slide 9).
 */

import { pathToFileURL } from 'node:url';
const pptxgen = (await import(pathToFileURL('C:/Users/nikT2/AppData/Roaming/npm/node_modules/pptxgenjs/dist/pptxgen.es.js').href)).default;

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.author = 'G.O.A.L.';
pres.title = 'How G.O.A.L. works';

const W = 13.33, H = 7.5, M = 0.6;

// Palette: the site's own, used the same way on every slide.
const BG = 'FFFFFF';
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

// ── 1. Title ───────────────────────────────────────────────────────
{
  const s = pres.addSlide();
  s.background = { color: DARK };
  s.addText('G.O.A.L.', { x: M, y: 1.9, w: W - 2 * M, h: 0.4, fontSize: 20, fontFace: BODY_FONT, color: ACCENT, bold: true, charSpacing: 4, margin: 0 });
  s.addText('How the library works', { x: M, y: 2.4, w: W - 2 * M, h: 1.5, fontSize: 54, fontFace: TITLE_FONT, color: 'FFFFFF', bold: true, margin: 0 });
  s.addText(
    'A short guide for the team — what happens when someone searches, where everything lives, and who decides.',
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

// ── 5. Where everything lives ──────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE PLUMBING', 'Four places, four jobs');

  const places = [
    ['Zotero', 'Where the records come from', 'Our team’s own library. 12,505 items collected there, 11,429 kept after duplicates are merged. It is read-only: we never write back to it.'],
    ['This website’s database', 'The editorial layer', 'Pins, post dates, who signed in, who changed what — and any record a curator has added. The only thing that changes by hand.'],
    ['The word list', 'Keyword search', '6.6 MB of titles, authors and abstracts. Ships with the page and is searched on your device.'],
    ['The meaning placements', 'Semantic search', '384 numbers per record, 11,442 of them, that let meaning be compared.'],
  ];
  places.forEach(([name, job, detail], i) => {
    const x = M + (i % 2) * 6.2;
    const y = 1.95 + Math.floor(i / 2) * 2.15;
    s.addText(name, { x, y, w: 5.9, h: 0.45, fontSize: 23, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(job, { x, y: y + 0.45, w: 5.9, h: 0.35, fontSize: 15, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(detail, { x, y: y + 0.85, w: 5.9, h: 1.1, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });
  slideNumber(s, 5);
}

// ── 6. A record nobody has filed yet ───────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE MISSING RECORD', 'Found one nobody had organised? Four steps.');

  s.addText('Not every item in Zotero sits in a theme folder — some were never filed. Those were invisible to the whole site, so nobody could curate them.',
    { x: M, y: 1.72, w: 11.5, h: 0.7, fontSize: 18, fontFace: BODY_FONT, color: MUTED, margin: 0 });

  const steps = [
    ['1', 'Find it', 'Search the whole library from the console — “All of Zotero” reaches every one of the 49,900 items, and “Not categorised yet” lists only the unfiled ones.'],
    ['2', 'Promote it', 'One button copies the record into our own store: it is now searchable, pinnable, and the AI can draft from it. Zotero is not touched.'],
    ['3', 'Place it', 'Pin it to a carousel, or leave it for the archive.'],
    ['4', 'Date it', 'The post date and status decide whether it appears on the home page or only in the archive.'],
  ];
  steps.forEach(([n, head, body], i) => {
    const y = 2.55 + i * 1.02;
    s.addText(n, { x: M, y, w: 0.55, h: 0.6, fontSize: 30, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(head, { x: M + 0.75, y: y + 0.02, w: 2.6, h: 0.5, fontSize: 20, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 3.45, y: y + 0.05, w: 8.6, h: 0.9, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('A promotion is recorded like any other change: who promoted which record, and when.',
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

// ── 8. Who decides what you see ────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'THE CURATOR’S JOB', 'Three choices, all human');

  const jobs = [
    ['Which carousel', 'A record can sit in Editorial Picks, Monthly Highlights, or one of the four themes.'],
    ['When it is posted', 'Its own date, separate from the day it entered Zotero — so a paper can be posted now or held.'],
    ['What the card says', 'The headline, the impact line, and the “what this record found” summary, drafted by AI and edited by a person.'],
  ];
  jobs.forEach(([head, body], i) => {
    const y = 2.0 + i * 1.45;
    s.addText(String(i + 1), { x: M, y, w: 0.55, h: 0.6, fontSize: 30, fontFace: TITLE_FONT, color: ACCENT, bold: true, margin: 0 });
    s.addText(head, { x: M + 0.75, y: y + 0.02, w: 3.6, h: 0.45, fontSize: 20, fontFace: BODY_FONT, color: TEXT, bold: true, margin: 0 });
    s.addText(body, { x: M + 4.55, y: y + 0.05, w: 7.5, h: 0.9, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('The “Editor reviewed” tag is earned — an editor has read it. Never on by default.',
    { x: M, y: H - 1.3, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: PRIMARY, bold: true, margin: 0 });
  slideNumber(s, 8);
}

// ── 9. Getting in ──────────────────────────────────────────────────
{
  const s = pres.addSlide();
  slideTitle(s, 'SIGNING IN', 'Only the team, and only deliberately');

  const facts = [
    ['Passwords are stored in a slow form', 'A wrong guess costs a thousand times more work than a right one, which is what makes guessing impractical.'],
    ['Five wrong guesses lock the email', 'For fifteen minutes, then it opens by itself. A person who has forgotten asks for a reset; a script moves on.'],
    ['A sign-in lasts twelve hours', 'Then the token expires and the console asks again — no session lives on forever.'],
    ['Roles decide what you may change', 'Curators pin and write, viewers only read, and only an administrator can add or remove a person.'],
  ];
  facts.forEach(([head, body], i) => {
    const x = M + (i % 2) * 6.2;
    const y = 2.0 + Math.floor(i / 2) * 2.0;
    s.addText(head, { x, y, w: 5.9, h: 0.5, fontSize: 20, fontFace: TITLE_FONT, color: PRIMARY, bold: true, margin: 0 });
    s.addText(body, { x, y: y + 0.5, w: 5.9, h: 1.2, fontSize: 16, fontFace: BODY_FONT, color: MUTED, margin: 0 });
  });

  s.addText('Every sign-in, successful or not, is written to the audit trail — and so is every promotion.',
    { x: M, y: H - 1.3, w: 11.5, h: 0.6, fontSize: 17, fontFace: BODY_FONT, color: ACCENT, bold: true, margin: 0 });
  slideNumber(s, 9);
}

// ── 10. The nightly process ────────────────────────────────────────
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

  s.addText('Two honest footnotes: neither job runs tonight on the order its own code describes — the second is set thirty minutes after the first, though the first reads what the second writes. And a record an editor promoted is folded in when the site is next built, not by the nightly job at all.',
    { x: M, y: H - 1.5, w: 11.5, h: 0.9, fontSize: 15, fontFace: BODY_FONT, color: ACCENT, margin: 0 });
  slideNumber(s, 10);
}

// ── 11. Watching it ────────────────────────────────────────────────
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
  slideNumber(s, 11);
}

// ── 12. Closing ────────────────────────────────────────────────────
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