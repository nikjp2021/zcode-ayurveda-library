# How the AI and data layers actually work

Written from the code, not from memory. Every claim below is traceable to a file;
where something is aspirational rather than live, it says so.

## The one-paragraph version

A question is embedded by **Cloudflare Workers AI**, searched against
**Zilliz Cloud**'s vectors, and the matching records are handed to
**NVIDIA's language model** to answer with citations. The collection itself is
**Zotero** → mirrored into **D1** → indexed into **R2** (keyword) and
**Zilliz** (semantic). Two **cron Workers** keep the mirror and the vectors in
step with Zotero overnight. The site itself is a static **Astro** build on
**Cloudflare Pages**, with a small **Functions** API.

## 1. The two search paths

These are different systems and they do not share an index.

| | Keyword search | Semantic search |
|---|---|---|
| Index | `search/docs.json` in **R2**, 6.6 MB | `goal_semantic` in **Zilliz**, 11,399 vectors |
| Built by | `scripts/build-search-index.js` → `upload-index.mjs` → R2 | `workers/vector-sync` (nightly) |
| Serving | `/api/search-index`, then scored **in the browser** | `/api/semantic`, embedded **server-side** |
| Model | none — string matching | `@cf/baai/bge-small-en-v1.5`, 384 dims |

The keyword index ships with the page's first interaction because it is one
request; the semantic index is queried, never downloaded. That is what makes all
11,399 records searchable rather than the ~800 that fit in a browser bundle.

## 2. Embeddings — where and by what

`functions/_shared/embed.ts` is the only path.

- **Primary:** Cloudflare Workers AI, `@cf/baai/bge-small-en-v1.5`, **384 dimensions**.
- **Fallback:** NVIDIA NIM `nvidia/nv-embed-v1` over
  `https://integrate.api.nvidia.com/v1/embeddings`.

The fallback is **written, tested, and disabled**. `embed.ts` records the finding:
the supplied NVIDIA key returns 404 for every embedding model — the functions are
not provisioned on that account ("for API testing use only"). Setting
`NVIDIA_API_KEY` alone does not switch providers unless the models respond.

The dimension is fixed at 384 and `assertWidth` enforces it on every call, because
vectors from models of different widths cannot be compared in cosine space — and
silently truncating them produces scores that look plausible and are meaningless.
Same rule in `_shared/vector.ts`: both stores must hold the same model's vectors or
a fail-over silently corrupts scores.

## 3. Generation — the RAG half

`functions/_shared/llm.ts`.

- **Model:** `nvidia/nemotron-3-ultra-550b-a55b`, NVIDIA NIM,
  `https://integrate.api.nvidia.com/v1/chat/completions`, 700 max tokens.
- Chosen by measurement, not preference: on this key it answers in 6.1 s while the
  nearest alternatives take 14–51 s.

`memo` in the same file records what else was tried and why it was not used —
including a 1T-parameter model that returned 200 but took 51 s for 72 tokens
because it spent its budget on reasoning.

## 4. How a RAG answer is built — `/api/ask`

`functions/api/ask.ts`. The point of the endpoint is the citation rule, so it is
worth reading in order:

1. **Embed** the question with Workers AI — the same model that seeded the index,
   so scores are comparable.
2. **Retrieve** the top 6 from the vector store. If the caller passed a `key`
   (a card's ASK AI button always does), that exact record is fetched with
   `getByKey()` and pinned as `[1]`, then neighbours fill the remaining slots.
3. **Ground** — the records become a numbered digest; the system prompt demands
   that every claim carry its `[n]`, refuses to fill gaps from general knowledge,
   and refuses medical advice.
4. **Answer** with NVIDIA, then return the sources with DOI links so a claim can
   be traced to the record that supports it.

A generation failure returns `ok:false` **with the retrieved records still
usable** — the search half never depends on the LLM half.

Why step 2's pin exists is documented in `04-traps.md`: semantic search puts no
premium on an exact title. A query for *"A glimpse of Ayurveda – The forgotten
history…"* returns six other history papers at 0.78–0.79 and not that paper itself.

## 5. The vector stores — two, deliberately

`functions/_shared/vector.ts`.

| | Zilliz Cloud | Cloudflare Vectorize |
|---|---|---|
| Role | **primary** | fail-over |
| Index | `goal_semantic`, 11,399 vectors | `goal-semantic`, 384 dims, cosine |
| Selection | `ZILLIZ_*` secrets set | unset the secrets, no redeploy |

Zilliz is primary because 11,399 × 384 = 4.4M dimensions, and Vectorize's free
tier caps an index at 5M — the next Zotero sync would have broken it.

Concrete limits worth knowing, because both have caused silent failures:
`topK` **20** and `getByIds` **20** on the Vectorize binding, and it **errors
rather than clamping**. Zilliz has no such ceiling. The interface exposes
`maxTopK` and `maxByIds` so a caller cannot pass a literal number.

Zilliz's Int64 primary key cannot hold a Zotero key, so it is derived (FNV-1a) and
the real key is stored as the dynamic field `zkey`. The numeric id is never a join
key.

## 6. What R2 is doing

One job: holding the keyword index.

- **Object:** `search/docs.json` — 6.6 MB, the document records.
- **Written by** `scripts/upload-index.mjs` locally, and by
  `workers/zotero-sync/src/index.ts` at night (SigV4, hand-rolled — `r2Put`).
- **Served by** `functions/api/search-index.ts`, cached hard at the edge.

Worth knowing before debugging: the bucket is in a jurisdiction whose **object
listing is unavailable** through the API, so `wrangler r2 object list` returns
nothing and `r2 object get` says the key does not exist — while the live endpoint
serves 6.6 MB from that very bucket. An empty list is a visibility limit, not a
deleted bucket.

## 7. What D1 is doing

`goal-editorial` — the live editorial layer, and the only stateful store on the
site. Everything in the repo is derived from it or replaced by it.

| Table | Holds |
|---|---|
| `zotero_items` | 11,399 synced records — the mirror. `pillar` derives from the Zotero collection |
| `pins` | Editorial picks. `slot` = which carousel (migration 004) |
| `post_dates` | The Astro post date and status per record (migration 006) |
| `carousel_settings` | Per-row item counts (migration 005) |
| `vector_items` | Which records are embedded — one row per vector |
| `users`, `audit_log`, `sync_cursor` | Auth, the editorial trail, the nightly cursor |

The repo holds **derived** copies the build can read (`src/data/pins.json`,
`src/data/archive-dates.json`), pulled from D1 by `scripts/sync-curation.js` and
`scripts/sync-dates.mjs`. The build cannot query D1 directly — D1 is a Workers
binding, available at request time but not during `astro build`.

## 8. The nightly process

Two **Workers**, because Cloudflare Pages Functions cannot host a scheduled
handler — Cron Triggers are a Workers feature. Both are deployed with live crons.

**`goal-vector-sync` — 03:00 UTC** (`workers/vector-sync/src/index.ts`)

1. Reads the current item list from the site's own `/api/search-index` — one
   request, no auth, and it is the same data the site searches, so index and site
   cannot drift.
2. Asks Vectorize which keys it already holds.
3. Embeds only the missing or changed ones, in batches of 100, with Workers AI.
4. Upserts them with the metadata the UI needs to render a result row.
5. Records a run row in D1.

Failures are deliberate: if the embedding quota is exhausted the run records
`status = failed` and exits 0, so the cron is not retried into a rate limit every
night.

**`goal-zotero-sync` — 03:30 UTC** (`workers/zotero-sync/src/index.ts`)

1. Fetches Zotero's delta since the last recorded library version.
2. Mirrors the changed records into D1.
3. Rebuilds the record index and PUTs it to R2 — the same object the API serves.
4. Re-embeds only the changed records into Zilliz.
5. Triggers a Cloudflare Pages rebuild (`PAGES_DEPLOY_HOOK`).
6. Records the run in the audit log.

**The cron order is wrong, and it is a live bug.** The zotero-sync comment says
"the re-indexer reads the index the sync worker writes, so sync must run first" —
but sync runs at 03:30, *after* the re-indexer at 03:00. The stated dependency and
the schedule disagree. See `GOVERNANCE.md` §10.

`goal-zotero-sync` also carries the pillar bug: its insert writes
`null, // pillar is derived at build time from the source collection`, and nothing
derives it. Fixed in the repo, **not yet deployed**.

## 9. What the AI is *not* doing

Per the Editorial Governance document, and enforced in the code rather than only
the prompt: the search and retrieval tools assist cross-terminology navigation.
They do not generate medical advice, diagnosis, or treatment recommendations —
`ask.ts` puts that rule in the system prompt and the panel renders it visibly.
Human editors decide what appears; `slot` and `post_dates` are the mechanism.

## 10. Where the agent comes in

The agent (ZCode) writes and ships the code above. It does not run any part of the
site: no model calls happen at build time, and nothing in this repository calls an
AI. At run time the only models are Workers AI (embeddings) and NVIDIA (answers),
both invoked by Cloudflare at request time. The agent's work is versioned in git;
the AI's work is not stored anywhere — every answer is regenerated per request and
nothing about it is persisted.