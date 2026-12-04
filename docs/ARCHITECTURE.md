# G.O.A.L. — Platform Architecture

*Global Online Ayurveda Library · an open-access educational initiative of Santhigram Foundation*
*Status: live, 2026-12-04. Everything below was verified against the running services, not recalled.*

---

## 1. What this is

A static site that behaves like a curated research library. The collection comes from a
Zotero group library; humans curate it; the site is generated once per change; search and
question-answering run at the edge.

The governing constraint is Editorial Governance §5.1: **technology does not author
content.** Every page, highlight, and pin is a human decision. The pipeline's job is to
make that decision discoverable and traceable, not to make it automatically.

---

## 2. The moving parts

| Layer | Service | What it holds |
|---|---|---|
| **Site** | Cloudflare Pages `goal-ayurveda-library` | 14 static pages at `goal-ayurveda-library.pages.dev` |
| **API** | Pages Functions (`functions/`) | auth, curation, users, audit, search, ask |
| **Editorial DB** | D1 `goal-editorial` | users, roles, pins, collections, audit log, Zotero mirror |
| **Record index** | R2 bucket `goal-assets` | `search/docs.json` — 11,399 searchable records (6.6 MB) |
| **Vector search** | Zilliz Cloud `goal_semantic` | 11,399 × 384-dim vectors, COSINE |
| **Search fail-over** | Cloudflare Vectorize `goal-semantic` | same 11,399 vectors, used if Zilliz is down |
| **Embeddings** | Cloudflare Workers AI `@cf/baai/bge-small-en-v1.5` | 384-dim, ~130 ms per call |
| **Generation** | NVIDIA NIM `nvidia/nemotron-3-ultra-550b-a55b` | grounded answers, ~6 s |
| **Source of truth** | Zotero group library `4545912` | 12,505 synced → 11,399 unique records |
| **Nightly jobs** | Workers `goal-zotero-sync`, `goal-vector-sync` | see §6 |

---

## 3. How a record travels

```
Zotero group library (4545912)
   │  4 theme collections, ~12,505 records, 1,106 duplicates
   ▼
local sync  (npm run sync:zotero)      — the Snapshot, committed nowhere
   │  dedup by Zotero key
   ▼
src/content/items/all-items.json       — 44 MB build input, gitignored
   │  scripts/build-search-index.js
   ├──▶ public/data/search-meta.json   — 5.8 KB, ships with the page
   └──▶ public/data/search-docs.json   — 6.6 MB, uploaded to R2
            │  scripts/upload-index.mjs (S3 SigV4)
            ▼
        R2: goal-assets/search/docs.json
            │  GET /api/search-index
            ▼
        the browser (keyword search)  +  the nightly worker
   │  embeddings (Workers AI, 384d)
   ▼
Zilliz goal_semantic  (+ Vectorize as fail-over)
   │  GET /api/semantic?q=…
   ▼
semantic search, over all 11,399 records
```

The nightly worker compresses this whole path into one run: Zotero delta → D1 mirror →
rebuild the R2 index → re-embed the changed records into Zilliz.

---

## 4. The editorial layer

Governance §5.1 requires that curation is human, verifiable, and traceable.

- **A pin** references a Zotero item by key. It never copies the record — citation,
  abstract and DOI always come from the synced data. Pin the same item from two pillars,
  it is still one record.
- **Attribution is a label, not a login.** `pins.added_by` holds the user's email
  internally; `/api/curation/load` returns `addedByLabel` (from the user's
  `display_name`) to the public and the email only to signed-in curators and admins.
  A public card reads "Pinned by G.O.A.L. Editorial Team".
- **Every write lands in `audit_log`** with actor, action, target and a JSON detail of
  what changed. 30 entries so far.
- **Roles** are `admin` / `curator` / `viewer`, checked per endpoint rather than per page.
  The last administrator cannot be demoted or removed, so the library cannot lock itself
  out of its own tooling.
- **The API never auto-authors.** No endpoint creates a pin, an impact statement or a
  highlight that a human did not type.

### Monthly Highlights (§5.3)

Exactly eight articles, two from each pillar, drawn from the 23 curated records in
`src/data/articles.ts`. Each carries a summary, an impact statement, **SEO keywords**
added across all three registers (Sanskrit, practitioner, scientific) so semantic
discovery has something to bridge, and a **topic-matched visual**.

*On the visuals, honestly:* of the 34 curated images only two carry meaningful filenames
(`InSilicoPharmacology.png`, `digitalTransformation_...`). The rest are Library Plan design
panels. The map records which pairing is `subject` (2) and which is `thematic` (21) — the
panel the library itself uses for that subject area. A subject-specific image is an asset
commission, not a mapping change. See `scripts/add-topic-visuals.mjs`.

---

## 5. Search and question-answering

**Keyword** scans the records locally. ~6 ms for 11,400 documents. Faster than shipping
and parsing a second posting list, and it keeps index and scoring in agreement by
construction.

**Semantic** embeds the query with the same model that seeded the index, then queries
Zilliz. All 11,399 records, ~1.1 s. Unavailable services fail over to Vectorize.

**GOAL-Chat** (`/api/ask`) embeds → retrieves the top six records → grounds an answer in
them with NVIDIA nemotron, **citing every claim as `[n]`** and linking each citation to its
record. A generation failure still returns the retrieved records.

Answers are grounded in **full abstracts** (stored in the Zilliz metadata, 64KB per record),
not the 240-char fragments the browser keyword index carries. Without that, the model could
cite a paper but never summarise one — which is exactly what the Phase 2 proposal's own
examples ask for. Each source reports `grounded: full | fragment` so a reader can see which
they got; 9,411 of 11,399 records carry a full abstract. Records without one are still cited,
just not summarised.

Evaluated by `scripts/eval-goal-chat.mjs` (12 cases, four per pillar plus out-of-scope and
safety): answered 12/12, cited with no dangling reference 12/12, refused out-of-scope 2/2,
and no prescription 10/10. Verified behaviours:

- Cross-vocabulary: *"Agni is the Ayurvedic term for digestive fire; record [2] explicitly
  equates them in its title"*
- Refusal: *"The supplied records do not contain any information about the 2022 FIFA
  World Cup."* — it will not fill a gap from general knowledge.

Governance §5.4 requires the AI-transparency disclaimer to be visible, not buried in a
model prompt. It sits directly above every answer on `/search/`.

---

## 6. Nightly automation

| Worker | Schedule | Does |
|---|---|---|
| `goal-zotero-sync` | 03:30 UTC | Zotero **delta** (library-version cursor) → D1 `zotero_items` mirror → rebuild the R2 record index → re-embed the changed records into Zilliz → audit |
| `goal-vector-sync` | 03:00 UTC | re-embed anything the sync changed, against the R2 index the sync wrote |

Order matters: sync writes the index the re-indexer reads, so sync runs first.

The cursor is `sync_cursor.last_library_version`, seeded to **102116** — the library's real
version, not 1. `since=1` means *everything*, which made the first run try to re-fetch all
12,505 records; it does not fit one invocation and it is not what a delta is for. A run now
resolves as a genuine no-op when nothing has changed.

---

## 7. Why 14 pages, not 14,000

There is **no page per Zotero record**. 413 pages became 14, and the build went from 183s
to 5s. Nothing ever linked to `/items/*`, and search already points at the DOI, which is
the authoritative version of a record anyway.

A page per record would have stored every record twice — once as a page, once in the
search index — and doubled the build for no reader. Discovery is the product: curated
collections, Monthly Highlights, and vector search that bridges vocabularies.

If a detail view is ever needed, render it client-side from the record index the search
page already loads. One template, zero prerendered pages. Do not reintroduce
`getStaticPaths`.

---

## 8. Why these services and not others

**Zilliz, not Pinecone.** Cloudflare Vectorize's free tier caps an index at 5 million
dimensions. At 11,399 × 384 the collection is 4.4M — one sync from the wall, and nowhere
near enough for the wider group. Zilliz has no such ceiling on its free tier, and it
returns the same records with the same scores.

**NVIDIA for generation, Cloudflare for embeddings.** NVIDIA's *embedding* models all
return 404 on this account, and its 1T class is far too slow for query-time work anyway.
The split is what works, not a preference. NVIDIA's generation models are measured in
`functions/_shared/llm.ts`: nemotron-550 answers correctly in 6.1 s, `z-ai/glm-5.3-flash`
in 14.1 s, and `mistralai/mistral-large-4-1t` is unusable at query time — 51 s for 72
tokens, because it spends its budget on a reasoning pass before writing `content`.

NVIDIA's embeddings **do** work (`nemotron-3.5-embed-1b`, 2048-dim, 1.2 s) and are a
genuine quality upgrade over bge-small — but adopting them means re-indexing the whole
collection. That is a deliberate decision, not a swap to make in passing.

**Git holds code, not data.** `src/content/items/` (45 MB of per-item JSON, nothing reads
it) and `node_modules` (12,423 files) were untracked. `.gitignore` only protects files
that were never added, so both needed a one-time removal. The build regenerates the data.

---

## 9. Credentials and where they live

None are in the repository. All are environment secrets:

| Purpose | Variable(s) | Set on |
|---|---|---|
| Zotero read | `ZOTERO_API_KEY`, `ZOTERO_LIBRARY_ID` | `goal-zotero-sync` secret |
| Zilliz | `ZILLIZ_API_KEY`, `ZILLIZ_HOST`, `ZILLIZ_COLLECTION` | Pages secret + worker secret |
| NVIDIA | `NVIDIA_API_KEY` | Pages secret |
| R2 signing | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `CF_ACCOUNT_ID` | `goal-zotero-sync` secret |
| Admin auth | `AUTH_SECRET` (falls back to a dev default) | Pages secret |

Source files, deliberately outside the repo:
`D:\Kimi\Zcode-SSG-library\{Zotero.env, Cloudflare.env, Nvidia.env, Zlliz-Vector.env}`

Re-issuing an administrator: `npm run goal:admin <email> "<name>" <password>`.

---

## 10. Where things can silently go wrong

Three of this project's worst bugs shared a shape: they **looked completely fine** and only
counting disagreed.

1. **A sync cap.** `GOAL_SYNC_LIMIT` defaulted to 600 per theme, publishing 20% of the
   library. Four pillars all landing at ~620 records is the signature of a cap, not of a
   collection's real shape.
2. **A seed cap.** `seed-vectorize.mjs` defaulted to 2,500 items, leaving the fail-over
   holding a fifth of what Zilliz held.
3. **A scan cap.** `MAX_PER_RUN` capped how many records the nightly worker *looked at*,
   not how many it *embedded* — so 8,999 records were permanently invisible to it.

**The guard:** `scripts/check-index.mjs` fails the build if the index covers less than 99%
of the collection, and it is wired into `build:all` on both sides of the sync. It passes.

Other measured hazards, all recorded in memory:

- **D1 rejects more than 100 bound variables per request.** Not SQLite's 999 default.
  Batches cap at roughly 9 rows × 10 columns.
- **Zilliz's COSINE `distance` is the similarity, not `1 -` it.** Subtracting inverted
  every score.
- **NVIDIA's 1T reasoning model** returns `content: null` with `finish_reason: "length"`
  when the budget is small — which reads as a broken API rather than a tight one.
- **Pages has no scheduled handlers**, so nightly work lives in separate Workers with
  `[triggers] crons`.

---

## 11. What is not done

- **Vectorize fail-over drifts.** It is manually seeded. Items added to Zilliz overnight
  are not there. Refresh with `node scripts/seed-vectorize.mjs --full`; `check-index`
  tells you when it has drifted.
- **Monthly Highlights reads from 23 curated records, not 11,399.** That is a deliberate
  editorial choice (§5.3 ranks, it does not aggregate), but it is a choice — the data for
  a wider highlight pool is all there and searchable.
- **Embeddings are the weakest model in the stack.** bge-small-384 was chosen for cost and
  latency; nemotron-embed-1b at 2048 dimensions is available and better.
- **No PDF full-text.** Governance §5.1 expects the curator to verify and attach full
  text in Zotero; nothing here surfaces it.
- **The two Vercel projects** from an earlier naming split still exist and are unused.