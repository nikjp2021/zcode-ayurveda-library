# Traps

Failures that have actually happened on this project. Each has a symptom, a cause,
and the check that catches it. Read this before you touch a service — several of
these presented as "the site is broken" when it was not, or as success when it was
not.

## 1. Production branch ≠ git branch

**Symptom:** deploys succeed every time, the production domain never changes, no
error anywhere.

**Cause:** `wrangler pages deploy` defaults to the current git branch. The project's
production branch was `main` while the repo was on `master`, so every upload was
classified **Preview** and the apex kept serving an older `main` build. We lost
about 40 minutes believing R2 and Zilliz were "offline" — they were never
offline; the page we were looking at predated them.

**Catch:** the Pages production branch must be `master`. Check it before and after:

```bash
npx wrangler pages deployment list --project-name=goal-ayurveda-library
# want Environment=Production Branch=master
```

`npm run preflight` fails on a mismatch.

## 2. Secret-type env vars are invisible to a pull

**Symptom:** a build works locally, fails or silently degrades after a deploy.

**Cause:** values pulled with `vercel pull` / wrangler secret listing do not include
secret-type variables. A token set as a secret is genuinely absent from the build
environment even though it exists in the dashboard.

**Catch:** after any secret change, hit the endpoint that consumes it. For
`NVIDIA_API_KEY` that is `/api/ask`; for `ZILLIZ_*` it is `/api/semantic`. A JSON
error body naming the missing var is the signal.

## 3. Preview and Production environments have different secrets

**Symptom:** a Preview deploy's `/api/semantic` says "not configured"; production
is fine.

**Cause:** the project's `production` environment config carries `NVIDIA_API_KEY`,
`ZILLIZ_API_KEY`, `ZILLIZ_HOST`, `ZILLIZ_COLLECTION`; the `preview` config carries
**none of them**. Verified via the Pages API `deployment_configs`.

**Catch:** if you ever deploy a non-production branch, mirror those four vars to
`preview`, or the branch will look broken in a way that is not its fault.

## 4. Credential parsing drifts between scripts

**Symptom:** `node scripts/seed-zilliz.mjs` dies with "Zilliz credentials not
found" while the live site works fine.

**Cause:** two scripts parsed the same file with different regexes. The file's
label is `API/Token --<64-hex>` (and the file is spelled `Zlliz`, not `Zilliz`),
but both scripts matched `/API\s*--/`, which can never match "API" followed by
"/Token". **The file was never wrong; the parser was.**

**Catch:** one shared parser, `scripts/zilliz-credentials.mjs`, used by every
script. If you touch it, run `node scripts/check-zilliz.mjs <key>` — it queries a
real record and crashes loudly if parsing is broken.

## 5. The R2 bucket exists but is not listable

**Symptom:** `wrangler r2 bucket list` shows `goal-assets`, but
`wrangler r2 object list goal-assets` returns nothing and
`wrangler r2 object get` says "The specified key does not exist" — yet
`/api/search-index` serves 6.6 MB from that very bucket.

**Cause:** the bucket is in a **jurisdiction that does not support object listing**
through the management API, so wrangler's list/get commands cannot see inside it.
The S3 API and the Worker binding are unaffected.

**Catch:** probe R2 via `/api/search-index`, not via wrangler. An empty
`r2 object list` is a visibility limit, not a deleted bucket.

## 6. Vectorize `topK` and `getByIds` cap at 20

**Symptom:** a query requesting more than 20 results fails with
`VECTOR_QUERY_ERROR 4006`, or an exact-key fetch returns nothing.

**Cause:** the binding caps both at 20 and **errors rather than clamping**.

**Catch:** `store.maxTopK` and `store.maxByIds` in `functions/_shared/vector.ts`
are the caps. Never pass a literal number to a `query()` or `getByIds()` call.

## 7. Semantic search cannot find a record by its title

**Symptom:** asking about "A glimpse of Ayurveda – The forgotten history and
principles of Indian traditional medicine" returns six *other* history papers and
the answer says "the records provided do not include a work titled …".

**Cause:** verified — the exact record ranks **outside the top 6** for its own
title. Semantic similarity puts no premium on an exact title match; a long
descriptive title embeds close to its topic, not to itself.

**Catch:** an exact record must be fetched by key. Cards pass `data-ask-key` and
`/api/ask` accepts `key` and pins that record as `[1]`. See
`getByKey()` in `functions/_shared/vector.ts`. Any new feature that must talk
about *one specific* record needs the same treatment — do not rely on the embedder
to find it.

## 8. Markdown asterisks rendered as literal text

**Symptom:** answers show `**bold**` in the browser.

**Cause:** the model emits markdown; the browser renders HTML. Fixed in
`AskPanel.astro` (`formatMarkdown`) and `Carousel.astro` (`formatFindings`) — both
convert `**x**` → `<strong>`, `*x*` → `<em>` before insertion. The Escape must
happen **before** the conversion, or a `**` inside text can still slip through.

## 9. `set:html` with unsanitised content

**Where:** `formatFindings()` in `Carousel.astro` feeds `set:html`.

**Status:** the input is repo-authored data, so this is not currently an injection
path. It becomes one the moment findings come from user text.

**Catch:** if findings ever become user-authored, escape first, convert second.

## 10. A generated-data file riding along with the deploy

**Symptom:** a deploy uploads 6 MB more than expected, or the site is slower.

**Cause:** `public/data/search-docs.json` is generated by `build:search` and
`upload:index` deletes it from `dist`. A build run **without** uploading leaves it
in place.

**Catch:** `npm run preflight` reports `dist/` contents; a 6 MB `search-docs.json`
in `dist/` means the upload step was skipped.