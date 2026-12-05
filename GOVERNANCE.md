# G.O.A.L. — Governance

One file. Everything needed to work on this project: what runs where, where the
configuration lives, where logs go, and what must be updated when something
changes. Read this first, every session.

The rule that keeps it true is at the bottom. `npm run preflight` enforces it —
it compares the LIVE STATE block below against the real services and fails when
they disagree.

---

## 1. What this is

G.O.A.L. — Global Online Ayurveda Library — an open-access scholarly repository
of Santhigram Foundation (US 501(c)(3)). A static Astro site on Cloudflare Pages,
with a small Functions API and an editorial database.

**Non-commercial, ad-free.** No medical advice. The technology locates and
explains curated records; humans decide what appears.

## 2. Directory index

The deployable project is this repo. The workspace root is **not** the project.

| Path | What it is |
|---|---|
| `src/pages/` | Routes. `index.astro` = home, `archive/` = the archive, `admin/` = console |
| `src/components/` | `Carousel`, `LivePicks`, `ArchiveCard`, `AskPanel`, `AskAiLink` |
| `src/data/` | `articles.ts` (23 curated records), `pins.ts`, `archive.ts` (reads the Zotero mirror), `cards.ts` |
| `src/content/items/all-items.json` | The Zotero mirror — 12,505 items, **44 MB, gitignored** |
| `functions/` | The API. `api/curation/*` = pins, post dates. `api/semantic`, `api/ask`, `api/search-index` |
| `workers/zotero-sync/`, `workers/vector-sync/` | The two nightly cron Workers |
| `migrations/` | D1 migrations, applied by hand — see §4 |
| `scripts/` | Build and operational scripts — see §6 |
| `docs/knowledge/` | The long-form companion: architecture, traps, credentials, and how the AI and data layers work |
| `docs/GOAL-how-it-works.pptx` | The team-facing deck — ten slides, non-technical, rebuilt by `node scripts/build-deck.mjs` |
| `dist/` | Build output, gitignored |
| `GOVERNANCE.md` | This file |

**Workspace root** (`D:/Kimi/Zcode-SSG-library/`): credential files (`Cloudflare.env`,
`Zlliz-Vector.env`, `Zotero.env`, `Nvidia.env`, `admin-login.env`), the old SSG
project, and the governance framework scripts (`docs/pre-flight/`, `scripts/pre-flight-check.sh`).
Not a git repository. Nothing here deploys.

## 3. Where configuration lives

| Thing | Where |
|---|---|
| Deploy config (bindings, production branch, crons) | `wrangler.toml` |
| Pages secrets — `ZILLIZ_API_KEY`, `ZILLIZ_HOST`, `ZILLIZ_COLLECTION`, `NVIDIA_API_KEY` | Cloudflare Pages → Environment variables |
| Pages **production branch** — must be `master` | Cloudflare dashboard (NOT `wrangler.toml`) |
| The Cloudflare API token + R2 S3 keys | `../../Cloudflare.env` |
| Zotero group 4545912 credentials | `../../Zotero.env` and repo `.env` |
| The Zotero mirror (44 MB) | `src/content/items/all-items.json`, gitignored — regenerate with `npm run sync:zotero` |
| Editorial state (pins, post dates, users, settings) | D1 — the live layer, never the repo |
| Derived editorial data the build reads | `src/data/pins.json`, `src/data/archive-dates.json` |

`docs/knowledge/05-credentials.md` has the detail, including the `Zlliz` spelling
(the file is spelled with two Ls; a search for `*illiz*` will not find it).

## 4. Where logs go

| Log | Where | Written by |
|---|---|---|
| Editorial audit trail | D1 `audit_log` — read at `/admin/` → Audit trail | every curation write |
| Deploy output | `wrangler pages deploy` stdout | you |
| Session log | `D:/Kimi/Zcode-SSG-library/docs/sessions/SESSIONS.md` | `npm run postflight` |
| Decision log | `D:/Kimi/Zcode-SSG-library/docs/decisions/DECISIONS.md` | you, on an ADR-worthy choice |
| ADRs | `D:/Kimi/Zcode-SSG-library/docs/adr/NNNN-title.md` | you |
| Worker runs | Cloudflare dashboard → Workers → Logs | the crons |

## 5. The database

D1 `goal-editorial` — `aac9af27-8a64-4057-94bb-9c6cedd3a697`.

| Table | Holds |
|---|---|
| `zotero_items` | 11,399 synced records. `pillar` is derived from the Zotero collection |
| `vector_items` | Which records are embedded — one row per vector |
| `pins` | Editorial picks. `slot` says which carousel (migration 004) |
| `post_dates` | The Astro post date + status per record (migration 006) |
| `carousel_settings` | Per-row item counts (migration 005) |
| `users`, `audit_log`, `sync_cursor` | Auth, trail, the nightly cursor |

**Applying a migration by hand:**
```
CF_TOKEN=$(grep -o 'cfat_[A-Za-z0-9]*' ../../Cloudflare.env | head -1)
curl -s -X POST \
  "https://api.cloudflare.com/client/v4/accounts/a6ccff0a3b9454a9bca8864c20535384/d1/database/aac9af27-8a64-4057-94bb-9c6cedd3a697/query" \
  -H "Authorization: Bearer $CF_TOKEN" -H "Content-Type: application/json" \
  -d "{\"sql\":\"$(cat migrations/00N-name.sql)\"}"
```

## 6. Every-day commands

```bash
npm run build                    # astro build → dist/  (976+ pages, ~10s)
node scripts/upload-index.mjs    # put the search index in R2, trim dist
CF_TOKEN=$(grep -o 'cfat_[A-Za-z0-9]*' ../../Cloudflare.env | head -1)
CLOUDFLARE_API_TOKEN=$CF_TOKEN npx wrangler pages deploy dist --commit-dirty=true
node scripts/sync-dates.mjs      # pull post dates from D1 before a build that must see them
npm run preflight                # the gate — verifies this file against reality
```

Never `npm run deploy`: it runs `build:all`, which re-syncs Zotero and fails on a
fresh clone because `check:index` needs the gitignored 44 MB mirror.

## 7. LIVE STATE

`npm run preflight` reads this block and compares it to the services. Every value
is a live measurement, not an intention.

```
PAGES_PROJECT        goal-ayurveda-library
PRODUCTION_BRANCH    master
D1_DATABASE          goal-editorial
R2_BUCKET            goal-assets
R2_INDEX_KEY         search/docs.json
ZILLIZ_COLLECTION    goal_semantic
ZILLIZ_CLUSTER       in01-37185a2436ef50a (gcp-asia-southeast1)
ZILLIZ_ENTITIES      11429
VECTORIZE_INDEX      goal-semantic
D1_PINS              14
D1_POST_DATES        0
D1_ZOTERO_ITEMS      11429
CURATED_ARTICLES     23
ZOTERO_GROUP         4545912
```

## 8. What must change when

| If you change… | Update, in the same commit |
|---|---|
| a service identifier | §5, §7, and `docs/knowledge/02-services.md` |
| a deploy step or the branch | §6, §7, and `docs/knowledge/03-deploy-runbook.md` |
| a credential location | §3 and `docs/knowledge/05-credentials.md` |
| anything that just broke | `docs/knowledge/04-traps.md` — symptom, cause, the check that catches it |
| how the AI or data layers work | `docs/knowledge/07-ai-and-data.md` — written from the code |
| a migration | §5 and this file's migration list |

`npm run preflight` catches drift **after** it has misled a session. The rule
above is what stops it misleading one in the first place.

## 9. Known traps — the short list

Full list in `docs/knowledge/04-traps.md`.

1. **Production branch ≠ git branch.** Deploys land in Preview silently; the apex
   never changes. The branch must be `master`.
2. **Preview and Production have different secrets.** Preview has no `ZILLIZ_*`, so
   a Preview deploy's semantic search reports "not configured".
3. **`is:inline` scripts are not transpiled.** TypeScript syntax in one is a
   SyntaxError that kills the whole IIFE, and it looks like a wiring fault.
4. **`define:vars` must list every prop** an inline script uses. Omitting one
   kills all hydration and the page looks fine.
5. **Twelve columns need twelve binds, in order.** A misaligned `slot` made every
   save 500 on `added_by NOT NULL`.
6. **R2's object listing is unavailable in its jurisdiction.** An empty
   `r2 object list` is not a deleted bucket — probe `/api/search-index` instead.
7. **The Zotero mirror is 44 MB and gitignored.** A fresh clone cannot build until
   `npm run sync:zotero` runs.
8. **The nightly cron order contradicts its own comment.** `goal-vector-sync`
   (03:00) runs before `goal-zotero-sync` (03:30), so the re-indexer reads the
   index before sync writes it.

## 10. Status: what is not done

Honesty here is the point of the file.

- `goal-zotero-sync`'s **pillar bug is fixed in the repo but not deployed**
  (`workers/zotero-sync/src/index.ts` wrote `null` for `pillar` on insert).
  D1 currently has zero null pillars, so it has not fired.
- **The cron order is still inverted** — see trap 8. Not reordered.
- `AUTH_SECRET` is unset, so tokens are signed with the development default.
- Credential rotation is outstanding.
- **The admin "Carousel counts" panel is not drawn.** Migration 005 is live and
  the ±20% governance band is wired into the bulk action's message, but the numbers
  cannot be edited yet.
- `post_dates` is written and read, but the archive only sees a post date after
  `scripts/sync-dates.mjs` runs and the site is rebuilt.