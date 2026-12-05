# Deploy runbook

The deployable unit is **this repo** (`prototype/zcode-library`), not the workspace
root. The root holds the old SSG library and the governance framework; it never
deploys.

## The one command

```bash
cd prototype/zcode-library
npm run build          # Astro static build → dist/
export CLOUDFLARE_API_TOKEN="$(grep -o 'cfat_[A-Za-z0-9]*' ../../Cloudflare.env | head -1)"
npx wrangler pages deploy dist --commit-dirty=true
```

`--commit-dirty=true` suppresses the warning about the uncommitted generated data
(`public/data/search-*.json`) without committing it.

**Do not** run `npm run deploy` from this repo. That script runs the full
`build:all` chain — a Zotero re-sync, a re-embed, an R2 upload and a D1 sync —
which is a much bigger operation than a routine site change and takes far longer.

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

## Cloudflare Web Analytics

The site counts its visitors with Cloudflare Web Analytics, already wired in
`src/layouts/BaseLayout.astro`: a defer-loaded beacon on every page, gated on the
`PUBLIC_CF_ANALYTICS_TOKEN` env var. No token → no script tag, which is why a build
without it is clean rather than broken.

Chosen because it adds no third party: it is the vendor already serving the site,
it is cookieless, and it does not fingerprint visitors — so no consent banner is
required for it.

**One step is left, and it cannot be done from here.** The site token is minted by
the dashboard, not the API: this project's token lacks the Web Analytics scope and
the create endpoint answers 405 to it. To finish, once:

```
1. Cloudflare dashboard → the Pages project → Web Analytics → Enable
2. copy the site token it shows
3. npx wrangler pages secret put PUBLIC_CF_ANALYTICS_TOKEN
   (paste the token; it is deliberately a plain env var, not a secret type —
    secret-type vars are invisible to builds, which is trap 2 above)
4. npm run build:all && npx wrangler pages deploy dist --project-name goal-ayurveda-library
```

The token is public by design — a client-side beacon prints it in the page — so it
is not a credential and does not belong in a secrets manager.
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


