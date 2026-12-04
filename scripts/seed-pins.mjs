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
  // ── Explore Ayurveda ──────────────────────────────────────────────
  {
    key: '2YKDP2ZY',
    headline: 'Agnikarma: from classical Samhitas to the modern clinic',
    impact:
      'Traces a thermal therapeutic from its textual description through to contemporary protocol, showing how a classical technique is validated rather than replaced.',
    pillar: 'explore',
  },
  {
    key: 'Q3XR5BJZ',
    headline: 'The tenfold diagnostic model, still taught',
    impact:
      'Sets out Dashavidha Pariksha as a complete examination system — and the strongest single answer to the claim that Ayurveda lacks a structured method of examination.',
    pillar: 'explore',
  },
  {
    key: '3547VRDW',
    headline: 'Mutraghata: surgical management in the classical texts',
    impact:
      'A worked example of urological description in the Samhitas, useful for anyone comparing classical operative care with its historical contemporaries.',
    pillar: 'explore',
  },

  // ── Connect Evidence ──────────────────────────────────────────────
  {
    key: '6S6T6PZA',
    headline: 'Ayurvedic intervention as an adjuvant — a measured claim',
    impact:
      'Reports effectiveness and safety for Ayurveda alongside conventional care, which is the framing the evidence base most supports and the least often stated.',
    pillar: 'evidence',
  },
  {
    key: 'DI4LH2GR',
    headline: 'Herbal oils for knee osteoarthritis, across trials',
    impact:
      'A systematic review of topical herbal oils — a broadly applicable intervention where the evidence is both larger and more consistent than the literature\'s reputation suggests.',
    pillar: 'evidence',
  },
  {
    key: 'XR2N7P9R',
    headline: 'Saffron: liver and kidney function over time',
    impact:
      'Reports organ-function outcomes rather than the biomarker surrogates common to most botanical trials, which makes it a rarer kind of safety study.',
    pillar: 'evidence',
  },

  // ── Drive Innovation ──────────────────────────────────────────────
  {
    key: 'BDF7VWNY',
    headline: 'AI in drug discovery, read against the classical corpus',
    impact:
      'Argues for integrating machine learning into discovery from traditional systems — and is candid about where the medicinal-plant literature is not yet fit to train on.',
    pillar: 'innovation',
  },
  {
    key: 'CXMGA43U',
    headline: 'Herbal medicine meets machine learning',
    impact:
      'A systematic review of the intersection, useful precisely because it maps what has been claimed against what has actually been demonstrated.',
    pillar: 'innovation',
  },
  {
    key: 'UIHIV4TL',
    headline: 'Predicting the active phytochemicals of Hingut',
    impact:
      'A network-pharmacology prediction workflow on a single classical formulation — a template that generalises to any named Ayurvedic preparation.',
    pillar: 'innovation',
  },

  // ── Promote Integration ───────────────────────────────────────────
  {
    key: 'XT7EE9QI',
    headline: 'A clinical guideline tested against usual practice',
    impact:
      'Compares guideline-led diabetes management with routine care — the question every integration programme eventually has to answer with numbers.',
    pillar: 'integration',
  },
  {
    key: 'QNEXV5J4',
    headline: 'Practitioners on non-communicable disease care',
    impact:
      'Interview evidence on how Ayurvedic practitioners position themselves in NCD care, which is the layer integration debates usually skip.',
    pillar: 'integration',
  },
  {
    key: '6HHURCPB',
    headline: 'Integrative and complementary practice in diabetes care',
    impact:
      'Describes how complementary practice actually sits alongside conventional diabetes management, rather than how it is prescribed to.',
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