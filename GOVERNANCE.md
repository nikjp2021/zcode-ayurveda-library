# G.O.A.L. — Governance

One file. Everything needed to work on this project: what runs where, where the
configuration lives, where logs go, and what must be updated when something
changes. Read this first, every session.

The rule that keeps it true is at the bottom. `npm run preflight` enforces it —
it compares the LIVE STATE block below against the real services and fails when
they disagree. It is a workspace-root script (`D:/Kimi/Zcode-SSG-library`, where
`scripts/pre-flight-check.sh` lives), not this repo's; from the repo run
`node scripts/preflight-live.mjs`.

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
| `src/pages/` | Routes. `index.astro` = home, `archive/` = the archive, `admin.astro` = console |
| `src/components/` | `Carousel`, `LivePicks`, `ArchiveCard`, `AskPanel`, `AskAiLink` |
| `src/data/` | `articles.ts` (23 curated records), `pins.ts`, `archive.ts` (reads the Zotero mirror), `cards.ts` |
| `src/content/items/all-items.json` | The Zotero mirror — 12,505 items, **44 MB, gitignored** |
| `functions/` | The API. `api/curation/*` = pins, post dates. `api/semantic`, `api/ask`, `api/search-index` |
| `workers/zotero-sync/`, `workers/vector-sync/` | The two nightly cron Workers |
| `migrations/` | D1 migrations 002–009, applied by hand — see §5 |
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
| Deploy config (bindings, production branch) | `wrangler.toml` — the two Workers' cron schedules live in `workers/*/wrangler.toml` |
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
| `pins` | Editorial picks. `findings`/review columns (003), `slot` says which carousel (004) |
| `post_dates` | The Astro post date + status per record (migration 006) |
| `carousel_settings` | Per-row item counts (migration 005) |
| `users` | Auth. Password columns (002); login throttle in `login_attempts` (008) |
| `audit_log`, `sync_cursor` | The editorial trail, the nightly cursor |
| `status_checks` | `/api/status` run history (007) |
| `rate_limits` | Per-route API rate limits (009) |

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
npm run build                    # astro build → dist/  (1,574 pages, ~13s)
node scripts/upload-index.mjs    # put the search index in R2, trim dist
node scripts/sync-dates.mjs      # pull post dates from D1 before a build that must see them
npm run preflight                # the gate — verifies this file against reality
                                # (workspace-root script; repo-local equivalent:
                                #  node scripts/preflight-live.mjs)
npm run backup                   # D1 + R2 dump + git tag — BEFORE any change
node scripts/guard-blocked.mjs   # the §11 blocked-actions guard, standalone
```

**The deploy command is deliberately omitted from this list.** The project
deploys from Git: a merge to `test` deploys the test site, a merge to `master`
deploys production, and both hold for the owner's approval via the GitHub
`environment` gate. The sequence is PR → merge to `test` → verify on test →
PR to `master` → approval → production. Production deploys are the owner's to
approve, recorded in DECISIONS.md with a verification by effect. An agent raises
the PR and stops there; it does not find a command that skips the gate and run it.

**`npm run deploy` is disabled by the pre-commit guard's rule 1**, and separately
its `build:all` re-syncs Zotero and fails on a fresh clone because `check:index`
needs the gitignored 44 MB mirror. **`npm run deploy:test` must never run in CI
either** — it re-seeds the whole test D1 from `backups/` (~23,500 rows written per
run, which exhausts the free-tier cap after about four merges), and `backups/` is
gitignored so CI would silently seed nothing.

**`npm run deploy` is disabled by the pre-commit guard's rule 1**, and separately
its `build:all` re-syncs Zotero and fails on a fresh clone because `check:index`
needs the gitignored 44 MB mirror.

## 7. LIVE STATE

`npm run preflight` reads this block and compares it to the services. The values it
measures automatically are PAGES_PROJECT, PRODUCTION_BRANCH, R2_BUCKET, D1_PINS,
D1_POST_DATES, D1_ZOTERO_ITEMS and CURATED_ARTICLES — every one of those is a live
measurement, not an intention. The remaining seven are declarations, measured by
hand when they change.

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
| an owner ruling, or a suggestion the owner rejected | §13, and §12 when the failure is new |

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
- **ASK AI retrieval is broken.** Four curator-flagged cases fail because
  `functions/_shared/glossary.ts` has **zero call sites** — the curator's synonym
  glossary was built and never wired into `functions/api/ask.ts`. The local trial
  path works (`node scripts/local-ask.mjs`), so the model is not the problem.
  See `docs/knowledge/09-ask-ai-relevance.md`.

## 11. Blocked actions — NEVER do these

These are hard. A change that breaks one is a regression, not an improvement.

**NEVER DELETE**
- Anything under `backups/`. **The site now deploys from Git, so a git commit is
  also a rollback point** — but D1 still has no undo, and this dump is the only
  snapshot of the database, so it stays.
- Any `backup-*` git tag.
- Any `.env` file, or `Cloudflare.env` / `Nvidia.env` / `Zlliz-Vector.env` /
  `Zotero.env` / `admin-login.env`. They hold the only copy of the credentials.
  In GitHub Actions the same values live as repository secrets — never in a
  workflow file.

**NEVER RUN**
- A deploy that names `goal-ayurveda-library` **from a script, a shell, or a
  `.mjs`.** Only `npm run deploy:test` may be run by hand, and only against
  `goal-ayurveda-test`. The one sanctioned path to production is
  `.github/workflows/deploy-prod.yml`, gated by the `production` environment so
  it holds for the owner's approval before it runs.
- `git push --force` to `master`.
- `git reset --hard` without first running `git status` and confirming ZERO
  untracked files in the working tree.
- Whole-file rewrites of any endpoint. Targeted patches only.

**NEVER DO WITHOUT EXPLICIT REVIEW**
- `mv`, `cp`, `git checkout --`, `git restore`.
- Hidden retries, silent overwrites, implicit cleanup. **On failure: STOP and report.**

**NEVER DO**
- **Print, log, or write raw key material** (`nvapi-…`, `cfat_…`, Zilliz bearer
  tokens, Zotero keys). Redact as `$KEY`. This was broken once on 2026-12-08 — a key
  was echoed into the chat. It must not happen again.
- Re-index or change `EMBED_DIMENSION` (384). A 768-dim model is a re-index, not a swap.
- Publish AI-generated text as a curated record. ASK AI answers questions about
  records; it does not author records (GOAL Editorial Governance).
- Mention backend systems (Zotero, Zilliz, Cloudflare) in public-facing copy.

**Bash calls stay small** — one-liners, under ~15 lines. Use the write/edit tools for
files, never a giant heredoc: an inline heredoc once broke a build by turning `\n`
into a real newline, and a broken chain swallowed an edit silently.

## 12. Adaptive rules — from diagnosed agent failures on this project

Not aspirational. Each line exists because the failure happened here.

> **Verify by effect — a live response, build output, or run result. NEVER a config
> read.** Reading a configuration value tells you what was configured, not what
> works. On 2026-12-08 the production env-var list was re-read over fifty times to
> answer a question only a live request could answer. That is the failure this names.

> **NEVER repeat a failed suggestion.** Track attempts; if it failed, try a different
> approach or ask.

> **NEVER suggest corrected-against actions.** When the owner corrects you, it goes on
> the session DO-NOT list immediately and is never suggested again that session.

> **ALWAYS ask before state-changing actions** — plan → "do it" → act → verify by
> effect → log.

> **NEVER confuse similar systems.** Name the exact system before suggesting anything.
> Two Pages projects (test and production), four services with similar names.

> **A rejection is a design signal, not noise.** When a step is refused, fix the
> design — do not retry the same step.

> **Requirements before solutions.** On a significant build, write the requirement
> down first, then the solution. Owner ruling, verbatim:
> *"YOU WRITE REQUIREMENTS FIRST AnD yOUR SOLUTIONS as docuMENT"*.

> **Quality is the agent's responsibility, measured.** The curator does not approve
> every generated answer. Owner ruling, verbatim:
> *"THE RESPONSE QUALITY IS GOOD -THATS your responsibility. I am not going to make my
> CURATOR red andapprove everything, they will audit few samples (may be) not approving
> everything --I never gave that"*. Which means there must be a number to look at —
> `node scripts/eval-retrieval.mjs` (the four curator-flagged cases, scored against
> the local index; `scripts/eval-ask.mjs` never existed).

## 13. Session DO-NOT list (current standing items)

- Do not suggest approving each generated ASK AI answer. Rejected by the owner; the
  curator samples, the agent owns the measurement.
- Do not suggest adding a second embedding model to the 384-dim index. `nomic-embed-text`
  is 768-dim and can only be trialled locally against a *different* space, never
  written to the index.
- Do not suggest reading a Cloudflare project's config as verification that a change
  works. Verify by effect.
- Do not print key material to satisfy a request for "the secrets".
- Do not suggest `npm run deploy` (see §6).

## 14. Decision protocol — verbatim logging

Any open choice resolved goes to `D:/Kimi/Zcode-SSG-library/docs/decisions/DECISIONS.md`
(the workspace-root file §4 names; the repo has no `docs/decisions/`) with all fields:
serial `D-YYYY-NNN` · date · session · tool/agent · CONTEXT · RECOMMENDED ACTION ·
APPROVED ACTION · **OPERATOR VERBATIM NOTE** · STATUS · VERIFICATION.

Paraphrasing an operator note is a governance violation — the nuance of the original
wording is often the point. Append-only: superseded entries are marked, never rewritten.
A decision that happened but was not logged in this format is an incomplete task.