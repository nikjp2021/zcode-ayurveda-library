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

## 11. The nightly sync dropped the pillar — armed, not yet fired

**Symptom:** a record appears on the site but is missing from its theme, or
`/api/semantic?pillar=explore` stops returning it. New items also stop being
findable by theme entirely.

**Cause:** `goal-zotero-sync` fetches each theme collection but collected the
results into a `Map` keyed by item key, so the pillar it arrived with was
discarded. The mirror write then hardcoded:

```ts
null, // pillar is derived at build time from the source collection
```

Nothing derives it. Step 3 of that worker rebuilds the R2 index **from the D1
mirror**, so a null pillar flows straight into the index the site serves.

The upsert made it worse: `ON CONFLICT(zotero_key) DO UPDATE SET` omitted
`pillar`, so rows updated by a later run kept whatever pillar they had while
freshly inserted rows got null — a mirror that is null for some records and not
others, which is far harder to notice than one that is uniformly null.

**State at 2026-12-04:** D1 has **zero** null pillars (evidence 5,934 / explore
2,820 / integration 1,570 / innovation 1,075), so no new item has been inserted
since the bug was deployed. `zotero.sync` has never written an audit-log entry,
and `sync_cursor.last_run_at` is still the 00:49 manual setup — the 03:30 UTC cron
has not completed a run that touched the mirror.

**Catch:** the fix is in the repo but **not yet deployed**. Once deployed, verify
with:

```sql
SELECT COUNT(*) FROM zotero_items WHERE pillar IS NULL;
```

**expected: 0.** A non-zero count means the worker is inserting without a pillar.

## 12. The nightly cron order contradicts its own stated intent

**Symptom:** a Zotero change re-embeds into Zilliz against the *previous* index.

**Cause:** `workers/zotero-sync/wrangler.toml` says, correctly, "the re-indexer
reads the index the sync worker writes, so sync must run first" — but the
schedules are inverted: `goal-vector-sync` fires at **03:00 UTC** and
`goal-zotero-sync` at **03:30**. So the re-indexer runs *before* the sync writes
the index it is meant to read.

Verified live: both crons exist (`vector-sync` `0 3 * * *`, `zotero-sync`
`30 3 * * *`), and `vector.sync` **has** run — 16 audit entries, latest
03:00:57 UTC — while `zotero.sync` has run zero times.

**Catch:** either move zotero-sync to 03:00 and vector-sync to 03:30, or accept
that the re-indexer lags one night. Do not leave the comment and the schedule
disagreeing.

## 13. The dashboard build command would fail, and your deploys bypass it

**Symptom:** a Pages build started from the dashboard fails immediately, even
though every direct `wrangler pages deploy` works.

**Cause:** the project's build command is `npm run build:all`, which ends in
`check:index` — and that check exits 1 when `public/data/search-docs.json` is
absent. That file is **gitignored** (it is 6.6 MB of derived data), so it does not
exist in a fresh clone and the build dies before syncing anything. It only passes
locally because the file happens to be on disk.

Your real deploys are `npx wrangler pages deploy dist` of a locally built `dist/`,
which is why this has never bitten.

**Catch:** either change the dashboard build command to `npm run build` (which does
not need the index), or make `build:all` regenerate the index before checking it.
Do not rely on the dashboard build until one of those is true.

## 14. The D1 mirror and the R2 index have already diverged

**Symptom:** theme counts differ between the admin's view and what visitors search.

**Cause:** two catalogues grew apart. Measured 2026-12-04:

| pillar | D1 mirror | shipped R2 index |
|---|---|---|
| evidence | 5,934 | 5,858 |
| explore | 2,820 | 3,407 |
| integration | 1,570 | 1,176 |
| innovation | 1,075 | 958 |

**Catch:** re-run `npm run build:search && npm run upload:index` to rebuild the
index from the mirror, then re-check. If they still disagree, the mirror and the
index were seeded from different data and one of them is the wrong source — decide
which before reconciling.

## 15. Admin search threw silently — an uncaught TypeError looks like a frozen page

**Symptom:** typing in the admin search box changes nothing. The list stays at
whatever it last showed. No error is visible anywhere.

**Cause:** a handler threw. Admin search read `state.index.inverted[term]`, but
the served index has no `inverted` key — `build-search-index.js` computes one and
then writes `search-docs.json` as `{ docs }` only, because the 10 MB combined
payload it once shipped was dropped to keep the deploy lean (the comment at the
write-out says exactly that). Nothing re-added it. `undefined[term]` throws inside
the `input` handler, the promise rejects unobserved, and the DOM is never touched.

**Why it was so hard to see:** an uncaught error in an event handler does not
blank the page or log anywhere a user looks. It just leaves the previous render in
place. The symptom is "nothing happens", which reads as a slow network or a dead
deploy.

**Catch:** if a page's interactivity "does nothing", open devtools' console before
concluding anything about the deployment. And test with a query that should return
**zero** results: a working filter visibly changes state (60 → 0), while a
throwing handler cannot change it at all.

Verified live after the fix, cross-checked against the index itself:
`bower` → 19 shown / 19 in index; `agnikarma` → 19/19; `obesity` ∩
`innovation` → 8/8; `pillar=innovation` → 60 shown / 958 in index (capped by the
60-item `slice`).

## 16. Synthetic clicks do not fire listeners — do not read that as "the handler is dead"

**Symptom:** a parallel session concluded the admin's interactivity was entirely
dead: "search doesn't filter, card Edit doesn't open, tabs don't switch, Mass text
edit doesn't open. Only sign-in works."

**What was actually true:** only search was broken (trap 15). Mass text edit, the
section tabs, and card Edit all work — verified with real input events: the mass
text panel opens, tabs switch the active section, and the Edit panel populates with
the record's key. The parallel session had also correctly noticed the deployed
bundle was byte-identical to the local build, which should have ruled out a
deployment cause, and kept going anyway.

**Cause:** clicks synthesised in-process (`element.click()`, dispatched events) do
not always reach handlers attached by an Astro-bundled module script. The listener
is there; the event never arrives.

**Catch:** before reporting a handler as unwired, drive it with real input — a
trusted `locator.fill()` / `locator.click()` through the browser bridge, or type
into the field. If a fill works and a click does not, suspect the click first.

**Corollary for triage:** when one interaction works and others "don't", check
what the working ones have that the broken ones lack. Here the broken one was the
only handler that read data the build no longer produces — which is why it alone
failed.

## 18. One rejected promise kills every button on the page

`loadCuration()` (module scope) called `drawSettings()`, which was declared
**inside** `init()`. The name did not resolve there. `loadCuration()` rejected,
`init()` stopped before it reached the line that wires `#unlock`, and every
control on the admin console — Sign in, search, pin, mass-edit, CSV — was dead on
arrival, with no error shown anywhere. A user reported it as "login not working";
it had nothing to do with login.

The failure mode is the trap. A rejected promise produces no console error the page
can render, and "the button does nothing" is indistinguishable from "the module
never got that far". Three separate defects were chased as separate bugs before
the single one above them was found.

**How to tell:** click a control and see whether *anything* happens — a validation
message, a label change, a fetch. If nothing happens, the listener was never
wired; find the rejection before touching handlers. The cheap proof of a live
handler is to click with **empty fields**: the validation message is the tell.

**How to prevent:** wire listeners before any `await`, and grep every function
declared inside `init()` for references from module scope. Verify in a browser,
not against the built output — parsing `dist/` reads template literals as markup
and misleads.
## 19. `--project-name` creates a site rather than choosing one

A deploy was attempted with `--project-name goal-app`. That name appears nowhere in
the project; the Pages project is `goal-ayurveda-library`, from `wrangler.toml`.
The flag does not fail on an unknown project — **it creates one**, and publishes
there, leaving the real site running the old build at the URL everyone already
has. It failed only because `CLOUDFLARE_API_TOKEN` was not exported to that shell.

A missing credential was the only thing standing between a typo and a live second
site, which is not a control.

**How to prevent:** name the project from `wrangler.toml`, never from memory, and
verify a deploy by checking the live bundle hash rather than reading wrangler's
“Deployment complete”. Also note the project has **no Git integration**
(`source: undefined`) — pushing to GitHub does not deploy, so a green push proves
nothing about what is live.
## 21. A binding PATCH that round-trips `deployment_configs` clears every secret

The project was configured through one PATCH that read `deployment_configs` from the
API and wrote it back, `env_vars` included. GET **deliberately omits secret values**
— secret vars are write-only, so the API returns `{ "NVIDIA_API_KEY": { "type":
"secret_text" } }` with no value. Writing that object back wrote each name with an
*empty* value: the names stayed, the values were cleared, and `/api/status` reported
Zilliz, NVIDIA and — with them — semantic search and Ask AI as **"secrets not set"**.
The stack went 6/6 to 4/6 on a deploy that reported success.

Two further traps stacked on top of it:

- **A secret change does not take effect until a redeploy.** The values were written
  correctly and the board still read 4/6, because env vars are baked into a
  deployment. Always redeploy after a secret or binding change, then re-check.
- **A regex that truncates a key corrupts it silently.** The Zilliz key is 104 hex
  characters; matching `[0-9a-f]{64}` produced a 64-character value that Zilliz
  answers 401 to. The output is a plausible-looking key and an authentication
  failure that reads as a stale credential, not a parsing bug.

**What to do:** `node scripts/restore-pages-secrets.mjs` re-sets all six from the
files in 05-credentials.md and preserves the bindings, then
`npx wrangler pages deploy dist`. `scripts/attach-analytics-binding.mjs` now refuses
to write `env_vars` at all — adding a binding must never be able to unset a
credential, and the two are not separable in one PATCH.
## 23. A console wired after a 6.6 MB download is dead until it lands

`init()` fetched `/api/search-index` first and wired every listener *after* it
resolved. On a live connection that download is seconds, so for those seconds
Sign in did nothing at all — no validation message, no "Signing in…", no error —
and the Carousel counts tab opened an empty panel. It reads as a broken console,
and nothing on screen says it is loading. Reported 2026-12-06 as "empty, doesn’t
work on live"; it worked fine against a local stub, which is the only reason it
survived that long.

**The cause is ordering, not the code.** Nothing in the wiring needs the index —
the handlers need `state.index` only when they *run*, and by then it is either
there or the run says it is not. So `wireUi()` runs first, `loadCuration()` and
`restoreSession()` follow (both small), and `hydrateIndex()` takes the big
download last, in the open.

Two things the fix needed beyond reordering: `search()` returns an empty list with
no throw while `state.index` is null, and `render()` says **"Loading the record
index…"** instead of "0 of the synced collection" — zero results *before* anything
loaded is indistinguishable from zero results *after* searching, and the second
would be a lie the reader cannot detect.

**How to catch it:** point a stub at the page and delay `/api/search-index` to a
few seconds, then click at one second. A local stub that answers instantly hides
this class of bug completely, which is why it shipped.
## 25. A panel nested inside a hidden panel is 0x0, and every class check says fine

The Carousel counts panel was written inside `#panel-users`, which is `display:none`
for non-admins. `showSection('settings')` removed `hidden` from the settings panel
correctly — and its parent was still `display:none`, so the panel measured 0x0 and
rendered nothing. Six inputs existed in the DOM; none of them were on screen. It was
reported three times as "empty" and "fixed" twice, because every check asked
`classList.contains('hidden')` on the panel itself and got the right answer to the
wrong question.

**A class test is not a visibility test.** What settles it:

- `getBoundingClientRect()` — a 0x0 rect is a panel that renders nothing.
- the **ancestor chain** — walk up and print each ancestor's `display` and height.
- `document.elementFromPoint()` at the panel's centre — is the panel the topmost
  element there, or is something covering it?

**The static guard:** `scripts/check-panels.mjs` parses the built HTML and fails if
any `panel-` id opens inside another `panel-` id. It runs in `build:all` and in the
pre-commit hook, and it is the cheap version of the browser measurement — a panel
nested in a hidden panel can never be shown, so it is a structural error rather than
a styling one. Verified against the original defect before being trusted.
## 26. `process.env` does not exist in a Worker, and the deploy says so quietly

A CORS fix added `process.env.SITE_ORIGIN` to a Pages Function. workerd has no
`process`, so the reference threw `ReferenceError: process is not defined` at module
scope — which takes the **whole Function** down. The deploy did not fail cleanly; it
printed `Failed to publish your Function` at the end of an otherwise green run and
left the previous version serving.

So the change looked *ignored* rather than broken: CORS still answered `*` after a
successful deploy, and the only way to tell was reading the whole output instead of
the summary line.

Two rules from it. In a Worker, configuration comes from the request, the binding,
or a value set on `globalThis` — never `process.env`. And when a change appears to
have no effect, check that the Functions bundle published at all before debugging
the code.

## 27. An audit can fail on its own footprints

A security audit that fires 121 requests at a rate-limited route and then asks the
same route for a normal answer gets a 429 for its trouble and reports the site as
broken. That is the audit's own doing. The real-question probe now treats a 429 as a
skip and says so, rather than failing or passing quietly.
## 28. A grid item overflows its track without `min-w-0`

**Symptom:** the page scrolls sideways, and cards or panels sit offscreen to the
right. On a full-width window it is invisible; in a narrow pane it is unusable.

**Cause:** a grid item's *automatic minimum size* is its min-content, and flex or
grid children do not shrink below that unless given `min-width: 0`. With a
`grid gap-4 sm:grid-cols-2 lg:grid-cols-3` container at a 400 px viewport, the
single track measures 335 px while each card rendered 718 px — the card's
min-content, twice the track plus a gap. The container reports its own width
correctly, so the parent chain *looks* right and only the leaf is wrong.

**Measured on the live admin (400 px viewport):**

| | before | after |
|---|---|---|
| card width | 718 px | 335 px |
| cards offscreen | 60 | 0 |
| page horizontal overflow | 351 px | 0 |

**Fix:** one class on the grid item — `min-w-0`.

**Catch:** measure, don't eyeball. The check that finds this is
`document.documentElement.scrollWidth - clientWidth` plus counting children whose
`getBoundingClientRect().right` exceeds the viewport. Both are non-zero when the
layout is broken even though every ancestor reports the width you expect.

**Corollary:** a narrow pane finds bugs a maximised window hides. When layout
quality is in question, check at the narrowest width you support, not the
widest.