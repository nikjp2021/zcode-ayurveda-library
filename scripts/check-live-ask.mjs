/**
 * Check that a deployed ASK AI endpoint returns a real answer, not a raw reply.
 *
 *   node scripts/check-live-ask.mjs [baseUrl]
 *
 * WHY THIS IS A SCRIPT AND NOT A BROWSER VISIT. On 2026-12-09 the live endpoint
 * served the model's own reasoning and a truncated JSON object as the answer
 * paragraph, and the only way that was caught was the operator reading the page.
 * A check that reads the page after it renders is a check that needs a human.
 * This reads the endpoint's JSON directly and asserts the shape the reader sees:
 * an answer that is prose, not `{ "answer": ...` and not the model's preamble.
 *
 * The questions are the two the operator reported from the live site, so the
 * default run re-tests the exact cases that failed.
 */

const BASE = process.argv[2] || 'https://goal-ayurveda-test.pages.dev';

const CASES = [
  {
    label: 'operator-reported (card ASK AI, pinned record)',
    question: 'Tell me about "Chemogenomics approaches to rationalizing the mode-of-action of traditional Chinese and Ayurvedic medicines"',
    key: null,
  },
  { label: 'operator-reported (home AskPanel)', question: 'how does Agni relate to digestive fire?', key: null },
  { label: 'the question the prompt was designed around', question: 'what does the evidence say about turmeric in knee osteoarthritis?', key: null },
];

/** The defect, stated as a test: none of these may be true of a served answer. */
function isRawReply(answer) {
  const text = String(answer || '').trim();
  if (!text) return 'empty';
  if (text.startsWith('{') || text.startsWith('```')) return 'a raw object';
  if (/"claims"\s*:/.test(text) || /"span"\s*:/.test(text)) return 'the JSON skeleton';
  if (/^(the user|i need|i should|let me|to answer)/i.test(text)) return 'the model reasoning';
  if (/as an ai|language model|cannot (answer|fulfil)/i.test(text)) return 'model boilerplate';
  return null;
}

let bad = 0;
console.log(`\n  checking ${BASE}/api/ask\n`);

for (const c of CASES) {
  let body;
  try {
    const res = await fetch(`${BASE}/api/ask`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(c.key ? { question: c.question, key: c.key } : { question: c.question }),
      signal: AbortSignal.timeout(120000),
    });
    body = await res.json();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    bad += 1;
    console.log(`  FAIL  ${c.label}\n        ${err.message}`);
    continue;
  }

  const answer = String(body.answer || '');
  const raw = isRawReply(answer);
  const hasSpanGate = 'verified' in body || 'grounded' in body;
  const answered = body.verified === true || Number(body.grounded) > 0;
  const problems = [];
  if (raw) problems.push(`served ${raw}`);
  if (hasSpanGate && !answered && !/could not produce|did not finish|no records/i.test(answer)) {
    problems.push('neither answered nor said it could not');
  }
  if (problems.length > 0) bad += 1;

  console.log(`  ${problems.length === 0 ? 'ok  ' : 'FAIL'}  ${c.label}`);
  console.log(
    `        ${hasSpanGate ? '' : '[old build, no span gate] '}` +
      `verified=${body.verified ?? '—'} grounded=${body.grounded ?? '—'} claims=${body.claims ?? '—'} unsupported=${body.unsupported ?? '—'}`,
  );
  for (const p of problems) console.log(`        ${p}`);
  console.log(`        answer: ${answer.slice(0, 110).replace(/\s+/g, ' ')}…`);
}

console.log(`\n  ${CASES.length - bad}/${CASES.length} clean`);
console.log(bad === 0
  ? '  The deployed endpoint returns answers, not raw model text.'
  : '  Do not promote this build: a served answer is not an answer.');
process.exit(bad === 0 ? 0 : 1);