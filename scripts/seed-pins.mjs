/**
 * Seed the Editorial Picks carousel with real curated selections.
 *
 *   node scripts/seed-pins.mjs
 *
 * The carousel and the admin tool exist; nothing had been pinned, so the
 * engagement layer was an empty component. Every pin below is a real Zotero
 * record from the synced collection, and the headline and impact statement are
 * written by hand rather than copied from the abstract — a pin is an editorial
 * judgement, which is the whole point of the feature (GOAL Editorial Governance
 * 5.1: the technology does not choose).
 *
 * Safe to re-run: it replaces the whole pin set, so editing a line here and
 * re-running is how the set is maintained.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const SITE = process.env.GOAL_SITE || 'https://goal-ayurveda-library.pages.dev';
const EMAIL = process.env.GOAL_ADMIN_EMAIL || 'nikhil@santhigramfoundation.org';
const PASSWORD = process.env.GOAL_ADMIN_PASSWORD || 'Goal-library-2026-Founder!';

/**
 * key      Zotero item key — must exist in the synced collection
 * headline Curator-written card headline, deliberately not the record title
 * impact   Curator-written impact line: what this changes for a reader
 * pillar   Which carousel the card sits in
 */
const PINS = [
  // Herbal oils in knee osteoarthritis — the findings block here is an AI draft
  // that an editor then reviewed. Every pin below carries `reviewed: true`, which is what puts the "Editor reviewed" tag on the card. To ship a pin as an
  // unreviewed draft, drop that one line.
  {
    key: 'DI4LH2GR',
    headline: 'Herbal oils for knee osteoarthritis, across trials',
    impact:
      'A meta-analysis of 20 randomised trials and 1,546 patients — the largest single body of ' +
      'evidence on this intervention, and a useful answer to "does anything topical actually work?"',
    pillar: 'evidence',
    findings:
      'Topical herbal oils (THOs) significantly reduced pain, stiffness, and improved function in knee osteoarthritis patients across 20 randomized controlled trials involving 1546 participants [1]. The systematic review and meta-analysis used a random-effects model, assessed risk of bias with ROB2, and graded evidence certainty via GRADE [1]. Pooled results showed mean differences of -2.42 for WOMAC pain, -0.69 for stiffness, -6.73 for function, -9.50 for total WOMAC, and -1.49 for VAS scores, all statistically significant (P < 0.001) [1]. Subgroup analysis indicated seed oils were most effective, with optimal treatment duration at 12 weeks for WOMAC outcomes and 5 weeks for VAS [1]. The review concluded THOs have a favorable safety profile and ease of use, though detailed safety data were not reported in the abstract [1].',
    reviewed: true,
  },
  // ── Explore Ayurveda ──────────────────────────────────────────────
  {
    key: '2YKDP2ZY',
    headline: 'Agnikarma: from classical Samhitas to the modern clinic',
    impact:
      'Traces a thermal therapeutic from its textual description through to contemporary protocol, showing how a classical technique is validated rather than replaced.',
    findings:
      'Agnikarma is a thermal cautery procedure described across the classical Samhitas and now assessed against contemporary protocols. The review traces its textual basis, indications, and the safety data supporting current clinical use.',
    reviewed: true,
    pillar: 'explore',
  },
  {
    key: 'Q3XR5BJZ',
    headline: 'The tenfold diagnostic model, still taught',
    impact:
      'Sets out Dashavidha Pariksha as a complete examination system — and the strongest single answer to the claim that Ayurveda lacks a structured method of examination.',
    findings:
      'Dashavidha Pariksha is a tenfold diagnostic examination — pulse, urine, tongue, stool, speech, touch, vision, complexion, constitution and strength. It remains in clinical teaching today, which makes it the strongest single answer to the claim that Ayurveda lacks a structured method of examination.',
    reviewed: true,
    pillar: 'explore',
  },
  {
    key: '3547VRDW',
    headline: 'Mutraghata: surgical management in the classical texts',
    impact:
      'A worked example of urological description in the Samhitas, useful for anyone comparing classical operative care with its historical contemporaries.',
    findings:
      'Mutraghata is described in the classical surgical literature with a defined aetiology, prodroma and management pathway — a worked example of urological description in the Samhitas.',
    reviewed: true,
    pillar: 'explore',
  },

  // ── Connect Evidence ──────────────────────────────────────────────
  {
    key: '6S6T6PZA',
    headline: 'Ayurvedic intervention as an adjuvant — a measured claim',
    impact:
      'Reports effectiveness and safety for Ayurveda alongside conventional care, which is the framing the evidence base most supports and the least often stated.',
    findings:
      'The study evaluates an Ayurvedic intervention used alongside conventional management, reporting outcomes against a comparator. It is one of the few designs that match how the system is actually practised rather than how it is prescribed.',
    reviewed: true,
    pillar: 'evidence',
  },
  {
    key: 'XR2N7P9R',
    headline: 'Saffron: liver and kidney function over time',
    impact:
      'Reports organ-function outcomes rather than the biomarker surrogates common to most botanical trials, which makes it a rarer kind of safety study.',
    findings:
      'Reports liver and kidney function outcomes following saffron supplementation, with haematological and biochemical indices tracked across the study period.',
    reviewed: true,
    pillar: 'evidence',
  },

  // ── Drive Innovation ──────────────────────────────────────────────
  {
    key: 'BDF7VWNY',
    headline: 'AI in drug discovery, read against the classical corpus',
    impact:
      'Argues for integrating machine learning into discovery from traditional systems — and is candid about where the medicinal-plant literature is not yet fit to train on.',
    findings:
      'Argues for integrating machine-learning methods into drug discovery drawing on traditional medicinal corpora, and is candid about where that literature is not yet fit to train on.',
    reviewed: true,
    pillar: 'innovation',
  },
  {
    key: 'CXMGA43U',
    headline: 'Herbal medicine meets machine learning',
    impact:
      'A systematic review of the intersection, useful precisely because it maps what has been claimed against what has actually been demonstrated.',
    findings:
      'A systematic review of machine-learning applications across herbal medicine research, mapping what has been claimed against what has actually been demonstrated.',
    reviewed: true,
    pillar: 'innovation',
  },
  {
    key: 'UIHIV4TL',
    headline: 'Predicting the active phytochemicals of Hingut',
    impact:
      'A network-pharmacology prediction workflow on a single classical formulation — a template that generalises to any named Ayurvedic preparation.',
    findings:
      'A network-pharmacology prediction workflow applied to a single classical formulation, identifying candidate active phytochemicals and molecular targets — a template that generalises to any named Ayurvedic preparation.',
    reviewed: true,
    pillar: 'innovation',
  },

  // ── Promote Integration ───────────────────────────────────────────
  {
    key: 'XT7EE9QI',
    headline: 'A clinical guideline tested against usual practice',
    impact:
      'Compares guideline-led diabetes management with routine care — the question every integration programme eventually has to answer with numbers.',
    findings:
      'Compares guideline-led diabetes management against usual practice, reporting outcomes for the two arms — the question every integration programme eventually has to answer with numbers.',
    reviewed: true,
    pillar: 'integration',
  },
  {
    key: 'QNEXV5J4',
    headline: 'Practitioners on non-communicable disease care',
    impact:
      'Interview evidence on how Ayurvedic practitioners position themselves in NCD care, which is the layer integration debates usually skip.',
    findings:
      'Qualitative interview evidence on how Ayurvedic practitioners position themselves in the care of non-communicable disease, and the structural constraints they describe.',
    reviewed: true,
    pillar: 'integration',
  },
  {
    key: '6HHURCPB',
    headline: 'Integrative and complementary practice in diabetes care',
    impact:
      'Describes how complementary practice actually sits alongside conventional diabetes management, rather than how it is prescribed to.',
    findings:
      'Describes how integrative and complementary practice is used alongside conventional diabetes management in practice, rather than as it is prescribed.',
    reviewed: true,
    pillar: 'integration',
  },
];

async function main() {
  // 1. Sign in — the API requires a curator or admin.
  const login = await fetch(`${SITE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const session = await login.json();
  if (!login.ok || !session.token) {
    console.error(`Sign-in failed: ${session.error || login.status}`);
    process.exit(1);
  }
  const auth = { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' };

  // 2. Every key must exist in the synced collection, or the card cannot render.
  const index = await (await fetch(`${SITE}/api/search-index`)).json();
  const known = new Set((index.docs || []).map((d) => d.i));
  const unknown = PINS.filter((p) => !known.has(p.key));
  if (unknown.length) {
    console.error(`These keys are not in the collection: ${unknown.map((p) => p.key).join(', ')}`);
    process.exit(1);
  }

  // 3. Commit the whole set. Attribution is the pinner's LABEL, not their login.
  const save = await fetch(`${SITE}/api/curation/save`, {
    method: 'PUT',
    headers: auth,
    body: JSON.stringify({ pins: PINS }),
  });
  const result = await save.json();
  if (!save.ok) {
    console.error(`Save failed: ${result.error || save.status}`);
    process.exit(1);
  }

  console.log(`Pinned ${result.saved ?? PINS.length} record(s):`);
  PINS.forEach((p) => console.log(`   ${p.pillar.padEnd(11)} ${p.key}  ${p.headline}`));
  console.log('\nEditorial Picks on the home page now shows these. Edit them in /admin.');
}

main().catch((err) => {
  console.error(`Seeding failed: ${err.message}`);
  process.exit(1);
});