#!/usr/bin/env node
/**
 * Enforcement for GOVERNANCE.md §11 "Blocked actions — NEVER do these".
 *
 *   node scripts/guard-blocked.mjs        (also wired into the pre-commit hook)
 *
 * WHY THIS EXISTS. §11 was written on 2026-12-08 as text, and text alone is not
 * enforcement — the governance framework this section was adapted from says so
 * in as many words: "Rules alone are not enforcement. This stack was governed by
 * text-only rules once and lost a working model set to silent failures." The
 * §11 rules already failed here once each, silently:
 *
 *   - an ASK AI change was judged by feel, went to production, and took two
 *     hours of one-file-at-a-time editing to undo, because nothing enforced
 *     "deploy to test only" (rule 1 / rule 5);
 *   - a live key was echoed into the chat on 2026-12-08 (§11, "Print raw key
 *     material — it must not happen again") (rule 2);
 *   - the site is deployed by direct upload with no Git integration, so
 *     backups/ is the only rollback that exists (rule 3);
 *   - EMBED_DIMENSION is 384 because the Vectorize index was seeded with a
 *     384-dim model; changing it is a re-index of ~11.4k vectors, not a swap
 *     (rule 4).
 *
 * The guard inspects the STAGED diff (the index — what a commit would
 * actually contain), fails the commit on rules 1-4, and warns on rule 5.
 * It never prints a matched secret value: rule hits report the file and the
 * pattern name only.
 *
 * Exit codes: 0 = clean (warnings allowed), 1 = blocked action, 2 = guard error.
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The paths this repo's §11 names explicitly. */
const EMBED_FILE = 'functions/_shared/embed.ts';
const ASK_FILE = 'functions/api/ask.ts';
const EVAL_FILE = 'scripts/eval-retrieval.mjs';
const DEPLOYED_PROJECT = 'goal-ayurveda-library'; // the one that must NEVER be deployed to

function git(...args) {
  return execFileSync('git', ['-C', ROOT, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function gitTry(...args) {
  try {
    return git(...args);
  } catch {
    return null;
  }
}

/** Only read blobs up to this size — content rules need source, not binaries. */
const MAX_BLOB_BYTES = 512 * 1024;

function stagedBlob(file) {
  const size = Number(gitTry('cat-file', '-s', `:${file}`) ?? '-1');
  if (size < 0 || size > MAX_BLOB_BYTES) return null;
  return gitTry('show', `:${file}`);
}

function headBlob(file) {
  const size = Number(gitTry('cat-file', '-s', `HEAD:${file}`) ?? '-1');
  if (size < 0 || size > MAX_BLOB_BYTES) return null;
  return gitTry('show', `HEAD:${file}`);
}

/** git quotes paths with non-ASCII / special chars; undo the minimal escaping. */
function unquotePath(p) {
  if (!p.startsWith('"')) return p;
  try {
    return JSON.parse(p.replace(/\\033/g, '\\u001b').replace(/\\"/g, '\\"'));
  } catch {
    return p;
  }
}

// ---------------------------------------------------------------------------
// Staged changes
// ---------------------------------------------------------------------------

function stagedChanges() {
  // --no-renames: a rename detected as R100 would hide the deletion half of
  // `mv backups/x backups/y`, and rule 3 must see the deletion.
  const raw = gitTry('diff', '--cached', '--name-status', '-z', '--no-renames');
  const files = [];
  if (raw) {
    const parts = raw.split('\0').filter((s) => s.length > 0);
    for (let i = 0; i + 1 < parts.length; i += 2) {
      files.push({ status: parts[i][0], path: unquotePath(parts[i + 1]) });
    }
  }
  return files;
}

/** Added lines of the staged diff: [{ file, line }]. One pass, -U0. */
function addedLines() {
  const raw = gitTry('diff', '--cached', '--no-renames', '-U0', '--no-color');
  const out = [];
  if (!raw) return out;
  let file = null;
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (line.startsWith('+++ b/')) {
      file = unquotePath(line.slice(6));
    } else if (line.startsWith('+') && !line.startsWith('+++')) {
      out.push({ file, line: line.slice(1) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
// Each returns { rule, title, hits: string[], warning?: boolean }.

/**
 * RULE 1 — NO DEPLOY TO PRODUCTION.
 * §11 NEVER RUN: "A deploy that names goal-ayurveda-library. Only
 * goal-ayurveda-test may be deployed to, and only by npm run deploy:test."
 * The incident: an ASK AI change went straight to production on feel, and
 * undoing it took two hours of one-file-at-a-time editing because direct
 * upload keeps no history.
 *
 * A hit is a staged deploy script — a changed file that either runs a
 * `wrangler pages deploy` command or is itself named deploy* — that names the
 * production project.
 */
function ruleNoProductionDeploy(changes, added) {
  const GUARD_PATH = 'scripts/guard-blocked.mjs'; // comments here quote the rule; never flag self
const DEPLOY_CMD = /\bwrangler\s+(?:pages\s+)?deploy\b/i;
  const isComment = (line) => /^\s*(?:\*|\/\/|#|<!--|"""|`)/.test(line);
  const hasSafeTarget = (line) => /--project-name\s+goal-ayurveda-test/.test(line);

  /**
   * Does this file carry a deploy command that could reach production?
   *
   * THE RULE IS ON THE COMMAND LINE, NOT ON THE FILE'S CONTENTS ANYWHERE. The
   * first version asked "does the file contain a deploy command anywhere, AND
   * name the production project anywhere" — two independent searches over the
   * whole file. That is the same defect as a guard matching any instance: it
   * flagged GOVERNANCE.md, which mentions `wrangler pages deploy` in a table
   * describing deploy output and the project name in prose describing this very
   * rule. Documentation of a rule is not a violation of it.
   *
   * Precision, and it is strictly stronger where it matters:
   *   - an executable file (package.json, a deploy script, a shell or JS file)
   *     with an unqualified `wrangler pages deploy` — no --project-name at all,
   *     so it deploys wherever the default points — is a hazard. Caught.
   *   - any file with a deploy command that EXPLICITLY names the production
   *     project on the command line is a hazard, prose or executable. Caught.
   *   - prose that mentions the command, or names the project in a separate
   *     sentence, is documentation. Not flagged.
   */
  const EXECUTABLE = /\.(json|sh|mjs|js|ts|cmd|ps1|yml|yaml)$/i;
  const NAMED_DEPLOY_SCRIPT = /(^|[\\/])[^\\/]*deploy[^\\/]*$/i;
  const namesProd = (line) =>
    line.includes(DEPLOYED_PROJECT) && new RegExp(`--project-name\\s+${DEPLOYED_PROJECT}`).test(line);
  function isDeployScript(file, content) {
    const lines = content.split('\n').filter((l) => DEPLOY_CMD.test(l) && !isComment(l));
    if (lines.length === 0) return false;
    if (EXECUTABLE.test(file) || NAMED_DEPLOY_SCRIPT.test(file)) {
      // A command that runs: unqualified means it defaults to production.
      return lines.some((l) => !hasSafeTarget(l));
    }
    // Prose: only an explicit production target on the command itself.
    return lines.some(namesProd);
  }

  const hits = new Set();
  for (const c of changes) {
    if (c.status === 'D') continue;
    if (c.path === GUARD_PATH) continue;
    const content = stagedBlob(c.path) ?? '';
    if (isDeployScript(c.path, content) && content.includes(DEPLOYED_PROJECT)) {
      hits.add(c.path);
    }
  }
  // Also catch the case where the diff itself adds the deploy command naming it.
  for (const a of added) {
    if (!a.file || a.file === GUARD_PATH) continue;
    if (
      /\bwrangler\s+(?:pages\s+)?deploy\b/i.test(a.line) &&
      a.line.includes(DEPLOYED_PROJECT)
    ) {
      hits.add(a.file);
    }
  }
  return {
    rule: 1,
    title: 'NO DEPLOY TO PRODUCTION',
    hits: [...hits],
    detail:
      'names the production project in a deploy context. Only goal-ayurveda-test ' +
      'may be deployed to, only by `npm run deploy:test` (scripts/deploy-test.mjs).',
  };
}

/**
 * RULE 2 — NO SECRETS IN THE DIFF.
 * §11 NEVER DO: "Print, log, or write raw key material (nvapi-…, cfat_…,
 * Zilliz bearer tokens…). Redact as $KEY. This was broken once on 2026-12-08 —
 * a key was echoed into the chat. It must not happen again." A committed key
 * outlives every .gitignore.
 *
 * Only the FILE and the PATTERN NAME are reported — never the value.
 */
function ruleNoSecrets(added) {
  // Zilliz tokens are 64+ hex chars used as `Bearer <token>` values.
  const patterns = [
    { id: 'nvidia api key (nvapi-…)', re: /\bnvapi-[A-Za-z0-9_-]{10,}/ },
    { id: 'cloudflare token (cfat_…)', re: /\bcfat_[A-Za-z0-9]{10,}/ },
    { id: 'zilliz bearer token (64+ hex after Bearer)', re: /bearer\s+[a-f0-9]{64,}/i },
  ];
  const hits = new Set();
  for (const a of added) {
    if (!a.file) continue;
    for (const p of patterns) {
      if (p.re.test(a.line)) hits.add(`${a.file} :: ${p.id}`);
    }
  }
  return {
    rule: 2,
    title: 'NO SECRETS IN THE DIFF',
    hits: [...hits],
    detail:
      'an added line matches a secret pattern. Redact as $KEY before committing — ' +
      'the 2026-12-08 key echo (GOVERNANCE.md §11) must not happen again.',
  };
}

/**
 * RULE 3 — NO BACKUP DELETION.
 * §11 NEVER DELETE: "Anything under backups/… Cloudflare has no undo and the
 * site is deployed by direct upload with no Git integration — that dump is the
 * only rollback that exists." Same for any `backup-*` git tag.
 */
function ruleNoBackupDeletion(changes, added) {
  const hits = new Set();
  for (const c of changes) {
    if (c.status === 'D' && (c.path === 'backups' || c.path.startsWith('backups/'))) {
      hits.add(c.path);
    }
  }
  // A tag deletion cannot be staged in the index, but it can be staged as part
  // of a script or a command the change introduces.
  const TAG_DELETE = /\bgit\s+tag\s+(?:-d|--delete)\s+["']?[^\s"']*backup-/;
  const TAG_PUSH_DELETE = /\bgit\s+push\s+\S+\s+:refs\/tags\/backup-/;
  for (const a of added) {
    if (a.file && (TAG_DELETE.test(a.line) || TAG_PUSH_DELETE.test(a.line))) {
      hits.add(`${a.file} :: deletes a backup-* git tag`);
    }
  }
  return {
    rule: 3,
    title: 'NO BACKUP DELETION',
    hits: [...hits],
    detail:
      'deletes a path under backups/ or a backup-* git tag. That dump is the ' +
      'only rollback that exists — the site deploys by direct upload.',
  };
}

/** The EMBED_DIMENSION literal from a blob, or null if it cannot be parsed. */
function embedDimension(blob) {
  if (blob == null) return null;
  const m = /EMBED_DIMENSION\s*=\s*(\d+)/.exec(blob);
  return m ? m[1] : null;
}

/**
 * RULE 4 — EMBEDDING DIMENSION UNCHANGED.
 * §11 NEVER DO: "Re-index or change EMBED_DIMENSION (384). A 768-dim model is
 * a re-index, not a swap." functions/_shared/embed.ts: "THE INDEX DIMENSION IS
 * FIXED AT 384… Adopting either means re-indexing 11,429 vectors."
 */
function ruleEmbedDimension(changes) {
  const change = changes.find((c) => c.path === EMBED_FILE);
  if (!change || change.status === 'D') return { rule: 4, title: 'EMBEDDING DIMENSION UNCHANGED', hits: [] };
  const next = embedDimension(stagedBlob(EMBED_FILE));
  const prev = embedDimension(headBlob(EMBED_FILE));
  let hit = null;
  if (next != null && prev != null && next !== prev) hit = `staged ${prev} -> ${next}`;
  else if (next != null && prev == null && next !== '384') hit = `staged ${next} (index is seeded at 384)`;
  return {
    rule: 4,
    title: 'EMBEDDING DIMENSION UNCHANGED',
    hits: hit ? [hit] : [],
    detail:
      `the EMBED_DIMENSION line in ${EMBED_FILE} changed. The Vectorize index ` +
      'was seeded with 384-dim vectors; any other width means re-indexing ' +
      '~11,429 vectors (vectors of different widths are not comparable in ' +
      'cosine space), not swapping a provider.',
  };
}

/**
 * RULE 5 — WIRING THE GLOSSARY REQUIRES THE EVAL (warning, not a failure).
 * §12 lineage: the ASK AI change that "was judged by feel, went to production,
 * made answers worse, and there was no measurement to say so beforehand" —
 * scripts/eval-retrieval.mjs is that measurement. A change to ask.ts without
 * it is how that happened.
 */
function ruleGlossaryNeedsEval(changes) {
  const stagedPaths = new Set(changes.map((c) => c.path));
  const asks = stagedPaths.has(ASK_FILE);
  const evals = stagedPaths.has(EVAL_FILE);
  const warn = asks && !evals;
  return {
    rule: 5,
    title: 'WIRING THE GLOSSARY REQUIRES THE EVAL',
    hits: [],
    warning: warn
      ? `${ASK_FILE} is modified but ${EVAL_FILE} is not. Run ` +
        '`node scripts/eval-retrieval.mjs` and confirm it passes BEFORE deploying.'
      : null,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  if (gitTry('rev-parse', '--is-inside-work-tree')?.trim() !== 'true') {
    console.error('guard-blocked: not inside a git work tree — cannot inspect the staged diff.');
    process.exit(2);
  }

  const changes = stagedChanges();
  const added = addedLines();

  const results = [
    ruleNoProductionDeploy(changes, added),
    ruleNoSecrets(added),
    ruleNoBackupDeletion(changes, added),
    ruleEmbedDimension(changes),
    ruleGlossaryNeedsEval(changes),
  ];

  console.log('GOAL §11 guard — blocked actions (scripts/guard-blocked.mjs)');
  console.log(`checked ${changes.length} staged path(s) against 5 rules\n`);

  let violations = 0;
  let warnings = 0;
  for (const r of results) {
    if (r.hits.length > 0) {
      violations += 1;
      console.log(`  RULE ${r.rule}  ${r.title.padEnd(30)}  BLOCKED`);
      for (const h of r.hits) console.log(`      - ${h}`);
      console.log(`      ${r.detail}\n`);
    } else if (r.warning) {
      warnings += 1;
      console.log(`  RULE ${r.rule}  ${r.title.padEnd(30)}  WARNING`);
      console.log(`      ${r.warning}\n`);
    } else {
      console.log(`  RULE ${r.rule}  ${r.title.padEnd(30)}  OK`);
    }
  }

  if (violations > 0) {
    console.log(
      `\nBLOCKED: ${violations} §11 violation(s). Fix the change, or the rule ` +
        'deliberately — GOVERNANCE.md §11 is a hard line.',
    );
    process.exit(1);
  }
  if (warnings > 0) {
    console.log(`\nclean — 0 violations, ${warnings} warning(s).`);
  } else {
    console.log('\nclean — no §11 violations.');
  }
  process.exit(0);
}

main();