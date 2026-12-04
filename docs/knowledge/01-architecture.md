# Architecture

    ┌──────────────────────────────────────────────────────────────────────┐
    │  Browser                                                             │
    │  ┌──────────────┐  ┌─────────────────┐  ┌──────────────────────────┐  │
    │  │ HeroSearch   │  │ Card carousels  │  │ AskPanel (GOAL-Chat)     │  │
    │  │ (keystroke)  │  │ + ASK AI        │  │                          │  │
    │  └──────┬───────┘  └────────┬────────┘  └───────────┬──────────────┘  │
    └─────────┼───────────────────┼──────────────────────┼─────────────────┘
              │                   │                      │
              ▼                   ▼                      ▼
    ┌──────────────────────────────────────────────────────────────────────┐
    │  Cloudflare Pages — goal-ayurveda-library                            │
    │                                                                      │
    │  static/    dist/       the built Astro site                        │
    │  functions/ Pages Functions — /api/*                                 │
    │                                                                      │
    │   /api/search-index ──► R2      (keyword index, 6.6 MB)              │
    │   /api/semantic      ──► Zilliz (semantic search)                    │
    │   /api/ask           ──► Zilliz + NVIDIA (GOAL-Chat, grounded)       │
    │   /api/curation/*    ──► D1     (editorial pins, audit)              │
    │   /api/auth/*        ──► Cloudflare Access + D1 (users, roles)       │
    └──────────────────────────────────────────────────────────────────────┘
              │                   │                      │
              ▼                   ▼                      ▼
    ┌───────────────┐   ┌────────────────┐   ┌─────────────────────────┐
    │ R2            │   │ Zilliz Cloud   │   │ NVIDIA API              │
    │ goal-assets   │   │ goal_semantic  │   │ (LLM generation)        │
    │ search/docs   │   │ 11,399 vectors │   │                         │
    └───────────────┘   └────────────────┘   └─────────────────────────┘
              │                   │
              │            (fail-over if ZILLIZ_* unset)
              │                   ▼
              │          ┌────────────────┐
              │          │ Vectorize      │
              │          │ goal-semantic  │
              │          │ 11,399 vectors │
              │          └────────────────┘
              ▼
    ┌───────────────────────────────────────────────────────────────────┐
    │ D1  goal-editorial                                                │
    │  users, pins, collections, collection_items,                      │
    │  audit_log, zotero_items, vector_items, sync_cursor               │
    └───────────────────────────────────────────────────────────────────┘

## The two content paths

**Curated (23 articles, hand-picked)** — `src/data/articles.ts` is authored data
committed to the repo. Changes need a rebuild to reach the site. Each carries a
`zoteroKey` joining it to its Zotero counterpart, which is what a card's ASK AI
button uses to pin the exact record.

**Synced (11,399 items)** — `scripts/sync-zotero.js` pulls Zotero group 4545912
into D1 and builds `public/data/search-docs.json`. This is generated data: it is
large (6.6 MB) and is **not** committed — the build uploads it to R2 and deletes
it from `dist`.

## The embedding contract

Zilliz and Vectorize must hold embeddings from the same model, or scores are not
comparable across a fail-over. Both are seeded with Cloudflare Workers AI
`@cf/baai/bge-small-en-v1.5` at 384 dimensions. Changing the model means
re-seeding **both** stores.

## Why Zilliz is primary and Vectorize is the fail-over

11,399 records × 384 dimensions = 4.4M dimensions. Cloudflare Vectorize's free
tier caps an index at 5M, so the next Zotero sync would have broken it. Zilliz
Cloud's free tier has no such ceiling. See
[ADR 0004](../../../../docs/adr/0004-zilliz-cloud-as-primary-vector-store.md).