/**
 * Attach the Analytics Engine binding to the live Pages project.
 *
 *   node scripts/attach-analytics-binding.mjs
 *
 * Two things about the shape, both found by bisecting the API's answers:
 *
 * 1. The binding is an **object**, not an array: `{ "GOAL-ANALYTICS": { dataset: … } }`.
 *    The array form the documentation implies is refused with 8000006.
 * 2. Only the settable fields can be sent. A GET→PATCH round-trip of the whole
 *    deployment_configs is refused, because it carries derived read-only keys
 *    (`fail_open`, `build_image_major_version`, `usage_model`, `placement`,
 *    `wrangler_config_hash`) that the API will not take back.
 *
 * Replacing the config rather than adding to it would silently drop DB, BUCKET, AI
 * and VECTOR_INDEX — a Pages project missing its D1 binding serves 500s on every
 * write route. This script preserves them by reading them first.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cred = readFileSync(path.resolve(ROOT, '../../Cloudflare.env'), 'utf8');
const token = cred.match(/cfat_[A-Za-z0-9]+/)[0];
const account = cred.match(/accounts\/([0-9a-f]+)/)[1];
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const PROJECT = 'goal-ayurveda-library';

/**
 * The dataset name the Pages API accepts. The dashboard offers "GOAL-SG", and the
 * API refuses it — Analytics Engine dataset names cannot contain a hyphen. The
 * binding keeps the hyphen the dashboard generated, which is why the Function reads
 * it by bracket notation.
 */
const BINDING = { 'GOAL-ANALYTICS': { dataset: 'GOAL_ANALYTICS' } };

const read = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`,
  { headers: H },
).then((r) => r.json());

const configs = {};
for (const env of ['preview', 'production']) {
  const prod = read.result.deployment_configs[env];
  configs[env] = {
    env_vars: prod.env_vars,
    d1_databases: prod.d1_databases,
    r2_buckets: prod.r2_buckets,
    ai_bindings: prod.ai_bindings,
    vectorize_bindings: prod.vectorize_bindings,
    analytics_engine_datasets: BINDING,
  };
}

const wrote = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`,
  {
    method: 'PATCH',
    headers: H,
    body: JSON.stringify({ deployment_configs: configs }),
  },
).then((r) => r.json());

if (!wrote.success) {
  console.error('PATCH failed:', JSON.stringify(wrote.errors));
  process.exit(1);
}

const verify = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${PROJECT}`,
  { headers: H },
).then((r) => r.json());

for (const env of ['preview', 'production']) {
  const c = verify.result.deployment_configs[env];
  console.log(
    `${env}: analytics=${JSON.stringify(c.analytics_engine_datasets)} | ` +
      `d1=${Object.keys(c.d1_databases || {}).join(',')} | ` +
      `r2=${Object.keys(c.r2_buckets || {}).join(',')} | ` +
      `ai=${Boolean(c.ai_bindings)} | ` +
      `vectorize=${Object.keys(c.vectorize_bindings || {}).join(',')}`,
  );
}