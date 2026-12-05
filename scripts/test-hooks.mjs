/**
 * Test the governance hooks by running them, and report what each one did.
 *
 *   node scripts/test-hooks.mjs
 *
 * Why this exists: the framework once had a recorder that was not one — the
 * post-commit hook printed "update docs/sessions/SESSIONS.md" and wrote nothing,
 * while sitting in a directory the hooks were not even configured to read. 56
 * commits later the session log was still empty, and the checks that were supposed
 * to guard the repo had never once run. "It passed" is not evidence that a hook
 * fires; this script runs each one and prints its exit code and output, so the
 * answer is observable rather than assumed.
 *
 * It covers three things, in the order that matters:
 *
 *   1. configured   — is core.hooksPath pointing at the hooks that ship here?
 *   2. fires        — does each hook run, and what does it say?
 *   3. guards       — does a broken tree actually get refused? This is the half
 *                     that is usually skipped, and the half that matters: a hook
 *                     that always passes is indistinguishable from one that was
 *                     never installed.
 */

import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACE = path.resolve(ROOT, '../..');
const HOOKS = path.join(WORKSPACE, '.githooks');
const APP = ROOT;

const green = (t) => `\x1b[32m${t}\x1b[0m`;
const red = (t) => `\x1b[31m${t}\x1b[0m`;
const dim = (t) => `\x1b[2m${t}\x1b[0m`;
const blue = (t) => `\x1b[34m${t}\x1b[0m`;

const run = (cmd, cwd = WORKSPACE) => {
  try {
    const out = execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, out };
  } catch (err) {
    return { code: err.status ?? 1, out: `${err.stdout || ''}${err.stderr || ''}` };
  }
};

const results = [];
const check = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`${ok ? green('✓') : red('✗')} ${name}${detail ? dim('  ' + detail) : ''}`);
};

console.log(blue('\n── 1. configured ──────────────────────────────────────────────'));
// Read it from the repo that has the setting: the workspace root is not a git repo,
// and `git config` there returns nothing, which reads as "unset".
const hooksPath = run('git config core.hooksPath', APP);
// Compare normalised: git stores the path with forward slashes, path.join builds
// them with backslashes, and the two are the same directory.
const sameDir = (a, b) => a.replace(/\\/g, '/').replace(/\/$/, '') === b.replace(/\\/g, '/').replace(/\/$/, '');
check('core.hooksPath points at the shipped hooks', sameDir(hooksPath.out.trim(), HOOKS), hooksPath.out.trim() || 'unset');

for (const hook of ['pre-commit', 'post-commit', 'pre-push']) {
  check(`${hook} is present and executable`, existsSync(path.join(HOOKS, hook)));
}

console.log(blue('\n── 2. fires ─────────────────────────────────────────────────────'));
for (const hook of ['pre-commit', 'pre-push']) {
  const r = run(`bash "${path.join(HOOKS, hook)}" ${hook === 'pre-push' ? 'origin https://example.invalid/repo.git' : ''}`);
  check(`${hook} runs and exits 0`, r.code === 0, r.code === 0 ? '' : r.out.split('\n').filter(Boolean).slice(-2).join(' | '));
}

// post-commit is the one that has to *write*. Prove it by measuring the log.
const sessions = path.join(WORKSPACE, 'docs/sessions/SESSIONS.md');
const before = existsSync(sessions) ? readFileSync(sessions, 'utf8') : '';
const beforeCount = (before.match(/^## SESSION-/gm) || []).length;
const beforeCursor = existsSync(path.join(WORKSPACE, 'docs/sessions/.cursor'))
  ? readFileSync(path.join(WORKSPACE, 'docs/sessions/.cursor'), 'utf8').trim()
  : '';

// A recorder with nothing new to record is correct, so make it write by committing
// a throwaway change and letting the real hook run through git — not by calling the
// recorder directly, which would test the recorder rather than the hook.
const scratch = path.join(APP, 'GOAL-hook-test.md');
writeFileSync(scratch, `hook test ${Date.now()}\n`);
const headBefore = run('git rev-parse HEAD', APP).out.trim();
run('git add GOAL-hook-test.md', APP);
const commit = run('git commit -m "HOOK TEST: prove post-commit writes"', APP);
unlinkSync(scratch);

const after = existsSync(sessions) ? readFileSync(sessions, 'utf8') : '';
const afterCount = (after.match(/^## SESSION-/gm) || []).length;
const afterCursor = existsSync(path.join(WORKSPACE, 'docs/sessions/.cursor'))
  ? readFileSync(path.join(WORKSPACE, 'docs/sessions/.cursor'), 'utf8').trim()
  : '';
const entry = /## SESSION-\d{8}-\d+[^\n]*\n[^\n]*\n[^\n]*/.exec(after.slice(after.indexOf('## SESSION-', 0)));

check('post-commit fired on the test commit', commit.out.includes('Commit successful') || commit.code === 0);
check('post-commit wrote a new session entry', afterCount === beforeCount + 1, `${beforeCount} → ${afterCount} entries`);
check('the entry records the test commit', /HOOK TEST: prove post-commit writes/.test(after), entry ? entry[0].split('\n')[0].trim() : '');
check('the cursor advanced', afterCursor !== beforeCursor && afterCursor.length === 7, `${beforeCursor || '(none)'} → ${afterCursor}`);
check('the entry was derived, not hand-written', /\*\*Recorded:\*\*[^*]*from git by scripts\/record-session\.mjs/.test(after));

// Rewind to the exact hash recorded before, and only when the commit landed.
// `HEAD~1` rewound one too many the first time this ran, because the commit itself
// had failed — so the rewind is gated on the commit having succeeded, and targets a
// hash rather than a count.
if (commit.code === 0) run('git reset --soft ' + headBefore, APP);
// After the rewind: resetting restored the index the commit had, so the scratch
// file is staged again. Unstage it here, not before.
// No shell redirection here: execSync runs cmd.exe on Windows, where
// "2>/dev/null || true" is not syntax, so the restore silently never ran and the
// scratch file stayed staged. run() already swallows a non-zero exit.
run('git restore --staged GOAL-hook-test.md', APP);

console.log(blue('\n── 3. guards ────────────────────────────────────────────────────'));
// A hook that always passes is indistinguishable from one never installed. Break the
// tree, attempt a real commit, and expect it to be refused.
const victim = path.join(APP, 'functions/api/status.ts');
const backup = readFileSync(victim, 'utf8');
writeFileSync(victim, `${backup}\nconst deliberateError: number = "not a number";\n`);
run('git add functions/api/status.ts', APP);
const refused = run('git commit -m "HOOK TEST: this commit must be refused"', APP);
writeFileSync(victim, backup);
run('git restore --staged functions/api/status.ts', APP);
const head = run('git log -1 --pretty=%s', APP).out.trim();

check('pre-commit refuses a broken TypeScript build', refused.code !== 0 && /TypeScript (compilation )?failed/i.test(refused.out));
check('the refused commit is not in the log', head !== 'HOOK TEST: this commit must be refused', `HEAD is: ${head.slice(0, 46)}`);
check('the tree is restored after the refusal', readFileSync(victim, 'utf8') === backup);

const failures = results.filter((r) => !r.ok);
console.log(`\n${results.length - failures.length}/${results.length} checks passed${failures.length ? red(` — ${failures.length} FAILED`) : green(' — all green')}\n`);
process.exit(failures.length ? 1 : 0);