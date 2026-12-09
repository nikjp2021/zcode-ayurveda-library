# AGENTS.md

Instructions for any agent working in this repository. Read [GOVERNANCE.md](GOVERNANCE.md)
first — it is the single source of truth for what runs where, where configuration
and logs live, and what must change when.

## Every session, without exception

```
npm run preflight     # before you touch anything — run from the workspace root
                      # (D:/Kimi/Zcode-SSG-library); this repo's package.json has no
                      # preflight script. Repo-local: node scripts/preflight-live.mjs
npm run postflight    # when you stop, before you close — also from the workspace root
```

`preflight` hits the live services and compares them to the LIVE STATE block in
GOVERNANCE.md. **It fails when that block is wrong** — which is the point: a stale
governance file must stop a session rather than let it inherit a false fact.
Compared automatically (`scripts/check-governance.mjs`): PAGES_PROJECT,
PRODUCTION_BRANCH, R2_BUCKET, D1_PINS, D1_POST_DATES, D1_ZOTERO_ITEMS,
CURATED_ARTICLES. The block's other six values (ZILLIZ_*, VECTORIZE_INDEX,
R2_INDEX_KEY, ZOTERO_GROUP) are declarations, not measurements.

`postflight` asks whether this session changed a service, a deploy step, a
credential location, or anything that just broke — and checks that the file it
makes stale was actually edited.

## The rule that keeps the file true

> If a commit changes a service identifier, a deploy step, a credential location,
> or anything that just broke, the same commit updates the file that describes it.

GOVERNANCE.md §8 lists exactly which file to touch for which kind of change.

## Deploying

```bash
npm run build
node scripts/upload-index.mjs
CF_TOKEN=$(grep -o 'cfat_[A-Za-z0-9]*' ../../Cloudflare.env | head -1)
CLOUDFLARE_API_TOKEN=$CF_TOKEN npx wrangler pages deploy dist --commit-dirty=true
```

The Pages production branch is `master`. Your git branch must match it — see
GOVERNANCE.md §9 trap 1, which is the one that wastes an hour silently.

## Verify with evidence, not intentions

Never report something works because you changed the code. Run it, and paste the
output. When a live check is involved, check it live.

Three failure modes that have already cost real time here:

- **A page that looks fine may be running static fallbacks.** Confirm hydration,
  not just that elements exist.
- **A test that passes may be testing the wrong thing.** Cross-check counts against
  the source of truth (`git rev-parse`, D1 row counts, the index), not against your
  own last test.
- **"No change" may mean your probe could not see the change.** When a browser
  cache or a stale tab can explain it, re-check in a fresh tab before concluding.

## Do not change the owner's data as a side effect of testing

If you must write to D1 to prove a write path works, restore what you changed and
show the before/after counts. Several pins and post dates have been touched this
way; each was put back.

## Two bugs this project has produced twice

1. **`is:inline` scripts are not transpiled** — TypeScript syntax in one is a
   SyntaxError that kills the whole IIFE and looks like a wiring fault.
2. **`define:vars` must list every prop** the inline script uses — omitting one
   kills all hydration and the page still looks correct.

Both were found by testing, never by reading. Test the thing you changed.

## Repo boundaries

- This repo (`prototype/zcode-library`) is the deployable project. The workspace
  root is not the project and is not a git repository.
- D1 holds the editorial layer live. Never copy it into the repo by hand — pull it
  with `scripts/sync-curation.js` / `scripts/sync-dates.mjs`, as the build expects.
- `src/content/items/all-items.json` is 44 MB and gitignored. A fresh clone cannot
  build until `npm run sync:zotero` runs.