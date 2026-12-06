/**
 * Check that every console panel is a sibling, not nested inside another one.
 *
 *   node scripts/check-panels.mjs
 *
 * The bug this guards against: the Carousel counts panel was written INSIDE the
 * People & roles panel. `showSection('settings')` removed `hidden` from it
 * correctly, but its parent is `display:none`, so the panel was 0×0 and rendered
 * nothing — six inputs existed in the DOM and none of them were on screen. Every
 * check I had run before that said "working", because they all tested
 * `classList.contains('hidden')` on the panel itself. A class test is not a
 * visibility test; the thing that matters is the rendered rect and the ancestor
 * chain.
 *
 * This is the cheap static version of that lesson: a panel nested inside another
 * panel can never be shown by removing its own `hidden`, so it is a structural
 * error, and it is findable without a browser. Runs in the build chain and the
 * pre-commit hook.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = path.join(ROOT, 'dist/admin/index.html');

if (!existsSync(PAGE)) {
  console.error(`No built admin page at ${PAGE} — run npm run build first.`);
  process.exit(1);
}

const html = readFileSync(PAGE, 'utf8');

/** Every id that begins with panel-, and the panels each one sits inside. */
const PANELS = ['panel-users', 'panel-settings', 'panel-status', 'panel-audit', 'panel-text', 'panel-edit'];

// Walk the HTML as a tag stream, tracking which panel ids are open. A `<div>` that
// opens while a panel id is open is inside that panel unless it closes it.
const stack = [];
const openIds = new Set();
const nesting = [];
const tag = /<(\/?)(div|section|main|body|span)([^>]*)>/g;
let m;
while ((m = tag.exec(html))) {
  const [, closing, name, attrs] = m;
  if (name === 'div' || name === 'section' || name === 'main') {
    const idMatch = /id="([^"]+)"/.exec(attrs);
    const id = idMatch ? idMatch[1] : null;
    if (!closing) {
      if (id && PANELS.includes(id)) openIds.add(id);
      stack.push({ id, panels: [...openIds] });
    } else {
      const top = stack.pop();
      if (top) openIds.clear(), top.panels.forEach((p) => openIds.add(p));
      if (id && openIds.has(id)) openIds.delete(id);
    }
  }
}

// A panel is mis-nested when it opens while another panel id is already open.
const bad = [];
tag.lastIndex = 0;
const seen = new Set();
while ((m = tag.exec(html))) {
  const [, closing, , attrs] = m;
  if (closing) continue;
  const id = (/id="([^"]+)"/.exec(attrs) || [])[1];
  if (id && PANELS.includes(id) && !seen.has(id)) {
    seen.add(id);
    // Recompute the open set at this point by walking again from the start.
    const before = html.slice(0, m.index);
    const opens = [...before.matchAll(/<div[^>]*id="([^"]+)"/g)].map((x) => x[1]).filter((v) => PANELS.includes(v));
    const closes = [...before.matchAll(/<\/div>/g)].length;
    const opensAll = [...before.matchAll(/<div[^>]*>/g)].length;
    // Depth of this panel = opens - closes up to here. If any *other* panel id is
    // still open at that depth, it is nested.
    let depth = 0;
    const t = /<(\/?)(div)([^>]*)>/g;
    let k;
    const openStack = [];
    while ((k = t.exec(before))) {
      const closingTag = k[1] === '/';
      const idm = (/id="([^"]+)"/.exec(k[3]) || [])[1];
      if (!closingTag) openStack.push(idm);
      else openStack.pop();
    }
    const enclosing = openStack.filter((v) => v && PANELS.includes(v) && v !== id);
    if (enclosing.length) bad.push({ panel: id, inside: enclosing });
  }
}

const panelsFound = [...html.matchAll(/id="(panel-[a-z]+)"/g)].map((x) => x[1]);
const unique = [...new Set(panelsFound)];

if (bad.length) {
  console.error('Panels nested inside another panel — they can never be shown by removing their own hidden class:');
  for (const b of bad) console.error(`  #${b.panel} is inside ${b.inside.map((p) => '#' + p).join(', ')}`);
  process.exit(1);
}

console.log(`✓ ${unique.length} panel(s), all siblings: ${unique.join(', ')}`);