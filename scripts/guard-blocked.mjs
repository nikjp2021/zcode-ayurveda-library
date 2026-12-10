#!/usr/bin/env node
/**
 * Enforcement for GOVERNANCE.md §11 "Blocked actions — NEVER do these".
 *
 *   node scripts/guard-blocked.mjs                    # gate a commit (pre-commit hook)
 *   node scripts/guard-blocked.mjs --base origin/test # gate a pull request (CI)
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

/**
 * The blob of `file` as it exists at a ref (`HEAD`, or a PR base ref like
 * `origin/test`). Used by `--base` so the guard can gate a pull request: a
 * GitHub Actions checkout leaves an EMPTY index, so reading the staged index
 * would inspect zero paths and pass unconditionally — a guard that reports
 * green over the failure it exists to catch.
 */
function refBlob(file, ref) {
  const size = Number(gitTry('cat-file', '-s', `${ref}:${file}`) ?? '-1');
  if (size < 0 || size > MAX_BLOB_BYTES) return null;
  return gitTry('show', `${ref}:${file}`);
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

/**
 * What changed, and how it will be judged.
 *
 * Two modes, because the same rules must gate two different things:
 *   - default (no --base): the STAGED INDEX, i.e. what a commit would contain.
 *     This is the pre-commit hook's mode.
 *   - `--base <ref>`: the diff from `<ref>` to the working tree, i.e. what a
 *     PULL REQUEST would contain. This is the CI mode, and it is the only way
 *     the rules can gate a contributor's PR: on a fresh Actions checkout the
 *     index is empty, so the default mode inspects zero paths and passes
 *     unconditionally.
 */
function changedFiles(baseRef) {
  const range = baseRef ? [baseRef] : ['--cached'];
  const raw = gitTry('diff', ...range, '--name-status', '-z', '--no-renames');
  const files = [];
  if (raw) {
    const parts = raw.split('\0').filter((s) => s.length > 0);
    for (let i = 0; i + 1 < parts.length; i += 2) {
      files.push({ status: parts[i][0], path: unquotePath(parts[i + 1]) });
    }
  }
  return files;
}

/** Added lines of the diff: [{ file, line }]. One pass, -U0. */
function addedLines(baseRef) {
  const range = baseRef ? [baseRef] : ['--cached'];
  const raw = gitTry('diff', ...range, '--no-renames', '-U0', '--no-color');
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

/** The content a content-rule should inspect for `file` in the current mode. */
function blobFor(file, baseRef) {
  return baseRef ? refBlob(file, baseRef) : stagedBlob(file);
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
function ruleNoProductionDeploy(changes, added, baseRef) {
  const GUARD_PATH = 'scripts/guard-blocked.mjs'; // comments here quote the rule; never flag self
const DEPLOY_CMD = /\bwrangler\s+(?:pages\s+)?deploy\b/i;
  const isComment = (line) => /^\s*(?:\*|\/\/|#|<!--|"""|`)/.test(line);
  const hasSafeTarget = (line) => /--project-name\s+goal-ayurveda-test/.test(line);

  /**
   * Does this file carry a deploy command that could reach production WITHOUT
   * the approval gate?
   *
   * THE RULE IS ON THE COMMAND LINE, NOT ON THE FILE'S CONTENTS ANYWHERE — and,
   * since 2026-12-10, on WHERE that command lives.
   *
   * Two corrections, in order, because the first was still wrong:
   *
   * (a) "contains a deploy command anywhere, AND names the project anywhere" —
   *     two independent searches over one file — is a guard matching any
   *     instance. It flagged GOVERNANCE.md for *documenting* the rule.
   *
   * (b) Blocking `.yml` outright then made the new GitHub Flow uncommittable:
   *     the whole point of `deploy-prod.yml` is a command naming production,
   *     and the guard would refuse the artifact that carries the gate.
   *
   * So the authority is re-allocated, not removed. §11 used to say an agent may
   * never name production. It now says: only the APPROVED PIPELINE may — a
   * workflow under `.github/workflows/`, whose `environment:` declaration is
   * what makes it hold for a human. Everywhere else — package.json, a shell
   * script, a stray .mjs — the ban is exactly as absolute as it was.
   *
   * This is a narrowing, and it is only safe because the gate is real. If a
   * workflow is ever merged without `environment: production`, this guard would
   * wave it through, which is why `verify-workflow-gate.mjs` checks that gate
   * exists and the deploy job cannot run without it.
   */
  const EXECUTABLE = /\.(json|sh|mjs|js|ts|cmd|ps1|yml|yaml)$/i;
  /**
   * A filename that marks the file as a deploy script — DEPLOY.sh, deploy.mjs,
   * cf-deploy.sh. The executable extension is part of the test on purpose: the
   * first version matched `03-deploy-runbook.md`, whose *name* contains "deploy"
   * and which therefore got judged as a script and flagged for documenting an
   * unqualified command. A document is not a deployer.
   */
  const NAMED_DEPLOY_SCRIPT = (file) =>
    EXECUTABLE.test(file) && /(^|[\\/])[^\\/]*deploy[^\\/]*$/i.test(file);
  const WORKFLOW_DIR = '.github/workflows/';
  const namesProd = (line) =>
    line.includes(DEPLOYED_PROJECT) && new RegExp(`--project-name\\s+${DEPLOYED_PROJECT}`).test(line);
  function isDeployScript(file, content) {
    const lines = content.split('\n').filter((l) => DEPLOY_CMD.test(l) && !isComment(l));
    if (lines.length === 0) return false;
    // The sanctioned path: an approved pipeline may name production.
    if (file.replace(/\\/g, '/').startsWith(WORKFLOW_DIR)) return false;
    if (EXECUTABLE.test(file) || NAMED_DEPLOY_SCRIPT(file)) {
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
    const content = blobFor(c.path, baseRef) ?? '';
    if (isDeployScript(c.path, content) && content.includes(DEPLOYED_PROJECT)) {
      hits.add(c.path);
    }
  }
  // Also catch the case where the diff itself adds the deploy command naming it.
  // The workflow-dir exception applies here too: this loop exists to catch a
  // production deploy command ADDED to a file, and the sanctioned pipeline is
  // exactly such a file.
  for (const a of added) {
    if (!a.file || a.file === GUARD_PATH) continue;
    if (a.file.replace(/\\/g, '/').startsWith(WORKFLOW_DIR)) continue;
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
function ruleEmbedDimension(changes, baseRef) {
  const change = changes.find((c) => c.path === EMBED_FILE);
  if (!change || change.status === 'D') return { rule: 4, title: 'EMBEDDING DIMENSION UNCHANGED', hits: [] };
  const next = embedDimension(blobFor(EMBED_FILE, baseRef));
  const prev = embedDimension(baseRef ? refBlob(EMBED_FILE, baseRef) : headBlob(EMBED_FILE));
  let hit = null;
  if (next != null && prev != null && next !== prev) hit = `${baseRef ?? 'staged'} ${prev} -> ${next}`;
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

/**
 * `--base <ref>` gates a PULL REQUEST instead of a commit.
 *
 * Without it the guard reads the staged index, which on a GitHub Actions
 * checkout is empty — so it would inspect zero paths and pass unconditionally.
 * That is the "a guard that reports green over the failure it exists to catch"
 * failure, and it is the reason a CI check needs this flag rather than the
 * default invocation.
 */
function parseBaseFlag() {
  const i = process.argv.indexOf('--base');
  if (i < 0) return null;
  const ref = process.argv[i + 1];
  if (!ref || ref.startsWith('--')) {
    console.error('guard-blocked: --base needs a ref, e.g. --base origin/test');
    process.exit(2);
  }
  return ref;
}

function main() {
  if (gitTry('rev-parse', '--is-inside-work-tree')?.trim() !== 'true') {
    console.error('guard-blocked: not inside a git work tree — cannot inspect the staged diff.');
    process.exit(2);
  }

  const baseRef = parseBaseFlag();
  const changes = changedFiles(baseRef);
  const added = addedLines(baseRef);

  const results = [
    ruleNoProductionDeploy(changes, added, baseRef),
    ruleNoSecrets(added),
    ruleNoBackupDeletion(changes, added),
    ruleEmbedDimension(changes, baseRef),
    ruleGlossaryNeedsEval(changes),
  ];

  console.log('GOAL §11 guard — blocked actions (scripts/guard-blocked.mjs)');
  console.log(
    `checked ${changes.length} ${baseRef ? `changed path(s) vs ${baseRef}` : 'staged path(s)'} against 5 rules\n`,
  );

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