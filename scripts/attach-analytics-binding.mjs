/**
 * Attach the Analytics Engine binding to the live Pages project.
 *
 *   node scripts/attach-analytics-binding.mjs
 *
 * This script **never touches env_vars**, and that is a deliberate rule rather than
 * an omission. An earlier version read the project and wrote the whole
 * `deployment_configs` back, `env_vars` included — but GET deliberately omits
 * secret values, because they are write-only (trap 2 in docs/knowledge/04-traps.md).
 * The round-trip therefore wrote every secret's *name* with an empty value: the
 * names stayed, the values were cleared, and Zilliz, NVIDIA and Zotero all read
 * "not set". The live stack went from 6/6 to 4/6 in one deploy, and the delta column
 * on the status board is what surfaced it — not the deploy, which reported success.
 *
 * Two more API facts, both found by bisecting the error messages:
 *
 * 1. The binding is an **object**, not an array — `{ "GOAL-ANALYTICS": { dataset: … } }`.
 *    The array form the documentation implies is refused with `8000006`, which reads
 *    as "invalid JSON type" and says nothing about the actual problem.
 * 2. The dataset name cannot contain a hyphen. The dashboard offers `GOAL-SG`; the
 *    Pages API refuses it. So the dataset is `GOAL_ANALYTICS` while the *binding*
 *    keeps the hyphen the dashboard generated — which is why `analytics.ts` reads it
 *    by bracket notation, a hyphen not being a property name.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cred = readFileSync(path.resolve(ROOT, '../../Cloudflare.env'), 'utf8');
const token = cred.match(/cfat_[A-Za-z0-9]+/)?.[0];
const account = cred.match(/accounts\/([0-9a-f]+)/)?.[1];
if (!token || !account) {
  console.error('No Cloudflare token or account id in Cloudflare.env.');
  process.exit(1);
}

const PROJECT = 'goal-ayurveda-library';
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const BINDING = { 'GOAL-ANALYTICS': { dataset: 'GOAL_ANALYTICS' } };

const read = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`,
  { headers: H },
).then((r) => r.json());

const configs = {};
for (const env of ['preview', 'production']) {
  const prod = read.result.deployment_configs[env];
  // Bindings only. env_vars is absent on purpose, and the assert below enforces it:
  // adding a binding must never be able to unset a credential.
  configs[env] = {
    d1_databases: prod.d1_databases,
    r2_buckets: prod.r2_buckets,
    ai_bindings: prod.ai_bindings,
    vectorize_bindings: prod.vectorize_bindings,
    analytics_engine_datasets: BINDING,
  };
}

for (const [env, c] of Object.entries(configs)) {
  if ('env_vars' in c) {
    throw new Error(
      `Refusing to write env_vars for ${env}: it would clear every secret on this ` +
        `project. Set the binding without touching env_vars, or restore the secrets ` +
        `with scripts/restore-pages-secrets.mjs.`,
    );
  }
}

const wrote = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`,
  { method: 'PATCH', headers: H, body: JSON.stringify({ deployment_configs: configs }) },
).then((r) => r.json());

if (!wrote.success) {
  console.error('PATCH failed:', JSON.stringify(wrote.errors));
  process.exit(1);
}

for (const env of ['preview', 'production']) {
  const c = wrote.result.deployment_configs[env];
  // A binding change takes effect on the next deploy, not on read-back: say so,
  // because a green line here is not evidence the Function can see it.
  console.log(
    `${env}: analytics=${JSON.stringify(c.analytics_engine_datasets)} | ` +
      `d1=${Object.keys(c.d1_databases || {}).join(',')} | ` +
      `r2=${Object.keys(c.r2_buckets || {}).join(',')} | ` +
      `ai=${Boolean(c.ai_bindings)} | ` +
      `vectorize=${Object.keys(c.vectorize_bindings || {}).join(',')}`,
  );
}
console.log('\nNow deploy — a binding only takes effect on the next deployment:');
console.log('  CLOUDFLARE_API_TOKEN=… npx wrangler pages deploy dist --project-name goal-ayurveda-library');