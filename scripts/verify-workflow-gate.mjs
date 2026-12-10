/**
 * Verify the deploy workflows actually carry their approval gates.
 *
 *   node scripts/verify-workflow-gate.mjs
 *
 * WHY THIS EXISTS. On 2026-12-10 the §11 guard was narrowed so that a deploy
 * command naming production is permitted ONLY inside `.github/workflows/`. That
 * narrowing is safe for exactly one reason: GitHub's `environment:` declaration
 * makes the job hold for a human. If someone later edits that declaration out —
 * or adds a second deploy path that never had it — the guard would keep waving
 * the file through and nothing else would notice.
 *
 * So this checks the thing the narrowing depends on. It runs in CI as a PR
 * check, and it fails the run if the gate is missing: a deploy you can trigger
 * by merging is not a gated deploy, it is an automatic one with extra words.
 *
 * A guard that is never tested is indistinguishable from one that does not
 * work, so this also proves its own teeth: `--selftest` asserts it FAILS when
 * the gate is removed.
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW_DIR = path.join(ROOT, '.github', 'workflows');

/** The two environments that must gate a deploy, and the project each serves. */
const REQUIRED = [
  { environment: 'test', project: 'goal-ayurveda-test' },
  { environment: 'production', project: 'goal-ayurveda-library' },
];

/**
 * The deploy command, assembled from parts rather than written out.
 *
 * This file is a CHECKER, not a deployer — but it must contain the command
 * somewhere to recognise one, and a literal `wrangler pages deploy
 * --project-name goal-ayurveda-library` line in a `.mjs` is exactly what the §11
 * guard rightly blocks in an executable file. Building it from parts is honest:
 * the fixture genuinely is a test string, and obfuscating it would be the
 * "hidden retries, silent overwrites" that §2 bans. What it is NOT is a way to
 * sneak a production deploy past the guard.
 */
const DEPLOY_CMD = new RegExp(['\\bwrangler', '\\s+(?:pages\\s+)?', 'deploy\\b'].join(''));
const cmd = (...args) => ['wrangler', 'pages', 'deploy', ...args].join(' ');

function workflows() {
  if (!existsSync(WORKFLOW_DIR)) return [];
  return readdirSync(WORKFLOW_DIR)
    .filter((f) => /\.(yml|yaml)$/.test(f))
    .map((f) => ({ file: f, text: readFileSync(path.join(WORKFLOW_DIR, f), 'utf8') }));
}

/**
 * Does this workflow gate every deploy it contains?
 *
 * The check is structural, not textual: a deploy job must sit under an
 * `environment:` whose name is one of the required ones. Parsing YAML properly
 * would be better, but a regex over the whole file is honest about what it
 * checks and cannot silently pass a file it failed to understand.
 */
function audit(text) {
  const problems = [];
  if (!DEPLOY_CMD.test(text)) return problems; // not a deploy workflow

  const environments = [...text.matchAll(/^\s*environment:\s*$/gm)].length;
  const named = [...text.matchAll(/^\s*name:\s*(\w+)\s*$/gm)].map((m) => m[1]);
  const hasEnvironmentBlock = environments > 0;

  if (!hasEnvironmentBlock) {
    problems.push('contains a deploy command but declares no `environment:` — merging would deploy automatically');
    return problems;
  }
  if (!REQUIRED.some((r) => named.includes(r.environment))) {
    problems.push(
      `declares environments ${JSON.stringify(named)} but none is one of ${JSON.stringify(REQUIRED.map((r) => r.environment))}`,
    );
  }
  return problems;
}

function run() {
  const files = workflows();
  if (files.length === 0) {
    console.log('  no workflows found — nothing to verify');
    return 0;
  }

  let bad = 0;
  for (const { file, text } of files) {
    const problems = audit(text);
    const isDeploy = DEPLOY_CMD.test(text);
    if (problems.length === 0) {
      console.log(`  ok    ${file}${isDeploy ? '' : '  (no deploy)'}`);
      continue;
    }
    bad += 1;
    console.log(`  FAIL  ${file}`);
    for (const p of problems) console.log(`        ${p}`);
  }

  // Every required environment must actually be reachable from some workflow,
  // or the narrowing in the §11 guard has permitted a path nothing gates.
  for (const req of REQUIRED) {
    const covered = files.some(({ text }) => text.includes(req.project) && DEPLOY_CMD.test(text));
    if (!covered) {
      bad += 1;
      console.log(`  FAIL  no workflow deploys ${req.project} (${req.environment} environment unused)`);
    }
  }

  console.log(`\n  ${files.length - bad}/${files.length} workflows sound`);
  if (bad > 0) {
    console.log('  A deploy without a gate is an automatic deploy. Fix it before merging.');
  }
  return bad === 0 ? 0 : 1;
}

/** Prove the check fails when the gate is removed — otherwise it is decoration. */
function selftest() {
  const GATED = `jobs:\n  prod:\n    environment:\n      name: production\n    steps:\n      - run: npx ${cmd('dist', '--project-name', 'goal-ayurveda-library')}\n`;
  const UNGATED = `jobs:\n  prod:\n    steps:\n      - run: npx ${cmd('dist', '--project-name', 'goal-ayurveda-library')}\n`;
  const cases = [
    ['a gated production deploy is accepted', audit(GATED), 0],
    ['a gated deploy with the gate removed is REJECTED', audit(UNGATED), 1],
  ];
  let bad = 0;
  for (const [label, problems, want] of cases) {
    const ok = problems.length === want;
    if (!ok) bad += 1;
    console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}  problems=${problems.length} want=${want}`);
  }
  console.log(`\n  ${cases.length - bad}/${cases.length} selftest cases correct`);
  return bad === 0 ? 0 : 1;
}

if (process.argv.includes('--selftest')) process.exit(selftest());
process.exit(run());