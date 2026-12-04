# G.O.A.L. Knowledge Base

What is running, where, and how to change it — the state a session needs before it
touches anything.

This lives **inside the project repo**, not in the workspace root. The root
(`D:/Kimi/Zcode-SSG-library`) is not a git repository: knowledge written there is
unversioned and lost to a fresh clone. Here it travels with the code that actually
deploys.

## The one-line summary

G.O.A.L. is a static Astro site on **Cloudflare Pages**. The API runs as **Pages
Functions** in the same deployment. Content comes from **Zotero**, the editorial
database is **D1**, the searchable index ships in **R2**, embeddings live in
**Zilliz Cloud** (with Cloudflare Vectorize as fail-over), answers are generated
by **NVIDIA** models, and the repo is deployed from branch **`master`**.

## Read these first

| If you want to know… | Read |
|---|---|
| what talks to what | [01-architecture.md](01-architecture.md) |
| every service and its identifier | [02-services.md](02-services.md) |
| how to deploy | [03-deploy-runbook.md](03-deploy-runbook.md) |
| what has already gone wrong once | [04-traps.md](04-traps.md) |
| which credential file holds what | [05-credentials.md](05-credentials.md) |
| how governance is enforced | [06-governance.md](06-governance.md) |

## How this stays true

`npm run preflight` (at the workspace root) checks the live services and compares
them against these files. When a check fails, it says what is wrong and how to fix
it, and exits non-zero.

These files are the **source of truth for identifiers**, not a copy of the
dashboard. If you change a service, change the file here in the same commit —
pre-flight will catch a mismatch, but only after it has already misled a session.

## Numbers at the time of writing (2026-12-04)

| Thing | Value |
|---|---|
| Zotero items synced | 11,399 unique (12,505 raw) |
| Vectors in Zilliz | 11,399 |
| Vectors in Vectorize | 11,399 (mirrored) |
| Editorial pins | 12 |
| Users | 1 |
| Audit log rows | 65 |
| Keyword index | 6.6 MB, served from R2 |
| Curated articles | 23 |

These drift. `npm run preflight` reports the live values; treat the table above as
of its date.