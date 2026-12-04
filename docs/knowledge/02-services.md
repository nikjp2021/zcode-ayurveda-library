# Services

Every external service, its identifier, and how to reach it. Identifiers are the
source of truth — copy from here, not from the dashboard.

## Cloudflare (account `a6ccff0a…`)

| Service | Identifier | Binding / env | Where configured |
|---|---|---|---|
| Pages project | `goal-ayurveda-library` | — | this `wrangler.toml` |
| Pages production branch | `master` | — | dashboard **or** API — see [04-traps](04-traps.md#1-production-branch) |
| D1 database | `goal-editorial` / `aac9af27-8a64-4057-94bb-9c6cedd3a697` | `DB` | `wrangler.toml` |
| R2 bucket | `goal-assets` | `BUCKET` | `wrangler.toml` |
| Vectorize index | `goal-semantic` (384 dims, cosine) | `VECTOR_INDEX` | `wrangler.toml` |
| Workers AI | bge-small-en-v1.5 | `AI` | `wrangler.toml` |
| NVIDIA API | — | `NVIDIA_API_KEY` | Pages secret |

**D1 tables** (`goal-editorial`): `users`, `pins`, `collections`, `collection_items`,
`audit_log`, `zotero_items`, `vector_items`, `sync_cursor`.

**D1 roles** (the `users.role` comment is the authority): `admin` manages users,
collections and all curation; `curator` pins and edits records; `viewer` is read
only (auditors, board members, reviewers).

## Zilliz Cloud — primary vector store

| | |
|---|---|
| Collection | `goal_semantic` |
| Cluster | `in01-37185a2436ef50a` (gcp-asia-southeast1) |
| Public endpoint | `https://in01-37185a2436ef50a.gcp-asia-southeast1.vectordb.zillizcloud.com` |
| Entities | 11,399 |
| Metric | cosine |

REST paths use **hyphens**: `/v2/vectordb/…`. Auth is a **Bearer token only** — no
username/password, despite the `zilliz-cloud-Dedicated-01-username-password.env`
file in the workspace root. Entities are addressed through the
`/v2/vectordb/entities/` path prefix. Milvus-style `code: 0` means success; a 200
body can still carry an error code.

The Zotero key is stored as the dynamic field `zkey`; the Int64 primary key is a
derived FNV-1a hash (`zillizId()` in `functions/_shared/vector.ts`) and is an
implementation detail, never a join key.

## Cloudflare Vectorize — fail-over

Index `goal-semantic`, 384 dimensions, cosine. Activated by **unsetting** the
`ZILLIZ_*` secrets — no code change, no redeploy. Binding caps: `topK` 20 and
`getByIds` 20 per call. Both caps have caused silent failures when a caller asked
for more rather than being clamped.

## NVIDIA — answer generation

Model used by GOAL-Chat (`functions/_shared/llm.ts`). Credentials in
`Nvidia.env` at the workspace root and as the `NVIDIA_API_KEY` Pages secret.

## Zotero — source collection

Group library **4545912**. 12,505 items raw, 11,399 unique after deduplication.
Credentials in `Zotero.env` (root) and `.env` (repo). Sync runs through
`scripts/sync-zotero.js`; the API calls are batched 25 items per request with a
30 s timeout.

## Cloudflare Access — /admin authentication

The admin portal at `/admin/` authenticates through Cloudflare Access.
`functions/api/auth/*` and the `users` table in D1 hold roles.