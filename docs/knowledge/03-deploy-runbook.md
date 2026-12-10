# Deploy runbook

The deployable unit is **this repo** (`prototype/zcode-library`), not the workspace
root. The root holds the old SSG library and the governance framework; it never
deploys.

## The flow (as of 2026-12-10)

Deploys come from Git, gated by approval. Nothing deploys because someone ran a
command.

```
feature/x ──PR──> test ──[approve]──> deploy goal-ayurveda-test
                     └──PR──> master ──[approve]──> deploy goal-ayurveda-library
```

1. **Open a PR.** `ci.yml` runs: sync Zotero, typecheck, the §11 guard against the
   PR's base ref, the workflow-gate check, build the search index, build, check
   panels, and assert the page count is ≥1500. No deploy — a passing PR must never
   be the thing that puts code in front of readers.
2. **Merge to `test`.** `deploy-test.yml` holds for approval, then deploys to
   `goal-ayurveda-test`. Verify on the test site.
3. **PR `test` → `master`.** `deploy-prod.yml` holds for approval, then deploys to
   `goal-ayurveda-library`.

The `environment:` declaration in each workflow is the gate. Removing it turns a
gated deploy into an automatic one, which is why `scripts/verify-workflow-gate.mjs`
runs in CI and fails the PR that removes it.

## The manual command (still works, and is when you have to be careful)

```bash
cd prototype/zcode-library
npm run build          # Astro static build → dist/
export CLOUDFLARE_API_TOKEN="$(grep -o 'cfat_[A-Za-z0-9]*' ../../Cloudflare.env | head -1)"
npx wrangler pages deploy dist --commit-dirty=true
```

`--commit-dirty=true` suppresses the warning about the uncommitted generated data
(`public/data/search-*.json`) without committing it.

**`--project-name` is mandatory.** `wrangler.toml` names `goal-ayurveda-library`, so
an unqualified `wrangler pages deploy` deploys **production** — which is how a test
build ends up live. `deploy-prod.yml` is the only file permitted to name it, and
even it names it explicitly.

**Do not** run `npm run deploy` from this repo. That script runs the full
`build:all` chain — a Zotero re-sync, a re-embed, an R2 upload and a D1 sync —
which is a much bigger operation than a routine site change and takes far longer.

**Do not** run `npm run deploy:test` in CI. It re-seeds the whole test D1 from
`backups/`: ~23,500 rows written per run, which exhausts the free-tier cap after
about four merges, and `backups/` is gitignored so CI would seed nothing at all.
Seeding is a deliberate, manual step.

## What each deploy actually uploads

Cloudflare only transfers files whose hash changed, so a typo fix uploads a
handful of assets, not 6 MB. `dist/_assets/` holds the built CSS/JS,
`dist/index.html` the home page, and the **Functions bundle** carries `functions/`
(the whole API). A change to any `functions/**` file re-uploads the bundle and can
be slower than the static part.

## The branch rule (the thing that silently wastes an hour)

The Pages project's **production branch is `master`**, and `wrangler pages deploy`
defaults to your current git branch. If those ever disagree again, the upload
succeeds and is classified as **Preview**, so the production domain keeps serving
the old build with no error anywhere.

```bash
# confirm the production branch is master, and that your deploy was Production
export CLOUDFLARE_API_TOKEN=...
npx wrangler pages deployment list --project-name=goal-ayurveda-library
# want: Environment = Production, Branch = master
```

`npm run preflight` checks this for you and fails the run if it is wrong.

## Why CI syncs Zotero before it builds

A fresh clone **cannot build**. `src/data/archive.ts` throws at module scope when
`src/content/items/all-items.json` is absent, and that 42 MB mirror is gitignored
because it is derived data. So every CI job runs `npm run sync:zotero` first. The
key is read-only on this account, so it cannot alter the collection; what it can do
is make the deployed content track Zotero rather than the branch, which is why the
page count is asserted after the build.

## Verifying a deploy

Four endpoints prove the whole stack is alive:

```bash
# keyword index (R2)
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' \
  'https://goal-ayurveda-library.pages.dev/api/search-index'

# semantic search (Zilliz)
curl -s 'https://goal-ayurveda-library.pages.dev/api/semantic?q=digestive+fire&limit=3' \
  | python -c "import sys,json; d=json.load(sys.stdin); print(d['ok'], d['vectorStore'])"

# GOAL-Chat (Zilliz + NVIDIA)
curl -s -X POST 'https://goal-ayurveda-library.pages.dev/api/ask' \
  -H 'Content-Type: application/json' -d '{"question":"what is Prakriti?"}'

# the page itself
curl -s 'https://goal-ayurveda-library.pages.dev/' | grep -c 'Handpicked by experts'
```

Expected: `200 6642609`, `True zilliz`, `"ok":true`, and a non-zero count.

## Pageview analytics — Cloudflare Analytics Engine

The site counts pageviews with **Cloudflare Analytics Engine**, through its own
endpoint: `functions/api/analytics.ts`. Dataset `GOAL_ANALYTICS`, bound as
`GOAL-ANALYTICS` on the Pages project. A visitor's browser posts one pageview on
load; the Function writes one data point. The beacon is in
`src/layouts/BaseLayout.astro` and ships on all 1,574 pages.

No third party is added, no cookie is set, and nothing identifies a person: the
payload is a path, the referrer's host, a viewport bucket and a language tag. No
consent banner is needed and none is shown.

```
index1   the path — the field every question about this data starts with
blob1    the referrer's host
blob2    the viewport bucket: phone / tablet / desktop
blob3    the browser language tag
blob4    the User-Agent, coarse and truncated
double1  1, so both COUNT(*) and SUM(double1) work
```

To read it:

```bash
curl -X POST \
  "https://api.cloudflare.com/client/v4/accounts/<account>/analytics_engine/sql" \
  -H "Authorization: Bearer $CF_TOKEN" \
  --data "SELECT index1, blob2, SUM(double1) FROM GOAL_ANALYTICS
           WHERE index1 LIKE '/archive/%' GROUP BY index1 ORDER BY 3 DESC LIMIT 10"
```

The SQL endpoint takes the query as a **raw body**, not as JSON — sending
`{"query": …}` is answered with an SQL parser error, which is a confusing way to be
told the shape was wrong.

### Two API facts this took to find

1. **The binding is an object, not an array** —
   `{ "GOAL-ANALYTICS": { dataset: … } }`. The array form the documentation
   implies is refused with `8000006`, which reads as "invalid JSON type" and says
   nothing about the actual problem.
2. **The dataset name cannot contain a hyphen.** The dashboard offers `GOAL-SG`;
   the Pages API refuses it — Analytics Engine dataset names are alphanumeric and
   underscore only. So the dataset is `GOAL_ANALYTICS` while the *binding* keeps
   the hyphen, which is why `analytics.ts` reads it by bracket notation: a hyphen
   is not a property name.

Re-attach the binding with `node scripts/attach-analytics-binding.mjs`, which
reads the existing config first and preserves DB, BUCKET, AI and VECTOR_INDEX —
replacing the config instead would drop them and every write route would 500.

Not used, and why: **Cloudflare Web Analytics.** Its site token is minted only in
the dashboard; this project's API token answers `405` to the create endpoint and
the token cannot be read back either. Analytics Engine needed no token at all, so
of the two dashboard-less options only one was available.
## When you change generated data

A Zotero re-sync changes the search index. Then the sequence matters:

1. `npm run build:search` → writes `public/data/search-docs.json`
2. `npm run upload:index` → copies it to R2 as `search/docs.json` and **deletes it
   from `dist`** (so it never rides along with the deploy)
3. `npm run build`
4. deploy as above

The object key is stable (`search/docs.json`) plus a content-hashed alias, so the
API and the uploader can never disagree about the name. Skip step 2 and the site
serves a stale index; `npm run preflight` flags the mismatch.


