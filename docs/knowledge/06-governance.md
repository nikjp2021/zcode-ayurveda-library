# Governance

What is enforced, by what, and where the records live.

## The two repos, and why they are separate

| | `D:/Kimi/Zcode-SSG-library` | `D:/Kimi/Zcode-SSG-library/prototype/zcode-library` |
|---|---|---|
| What it is | the original SSG library + the governance framework | **the G.O.A.L. site — what deploys** |
| Git | **not a repository** | git repo, branch `master`, pushed to GitHub |
| Deploys | never | always |
| Holds | `docs/`, `scripts/*.sh` (pre-flight, post-flight, tasks, ADR, session), `.githooks`, `.github/workflows/governance.yml` | the site, the API, and **this knowledge base** |

The split is the trap. A session that starts at the root sees the governance
framework and reasonably assumes it describes the site. It does not — its ADRs
still describe ChromaDB on localhost, which has not been the stack for months.
The knowledge base was deliberately moved **into the deployable repo** so it is
versioned with the code and cannot drift out of a clone.

## Enforcement

| Gate | Runs | Exits non-zero when |
|---|---|---|
| `npm run preflight` (root) | before work | a live service is unreachable, a credential file is missing, the Pages production branch is not `master`, or `dist/` is inconsistent |
| `npm run postflight` (root) | after work | never — it records, it does not gate |
| `scripts/preflight-live.mjs` (this repo) | called by pre-flight | same as above, in Node so it works without the shell wrappers |

The live checks hit the real services rather than re-reading these files, so a
file that says "all green" cannot make a broken deployment green.

## What gets recorded, and where

| Record | File | Updated by |
|---|---|---|
| Session log | `D:/Kimi/Zcode-SSG-library/docs/sessions/SESSIONS.md` | post-flight |
| Decision log | `D:/Kimi/Zcode-SSG-library/docs/decisions/DECISIONS.md` | you, on an ADR-worthy choice |
| ADRs | `D:/Kimi/Zcode-SSG-library/docs/adr/NNNN-title.md` | you |
| Tasks | `D:/Kimi/Zcode-SSG-library/docs/tasks/TASKS.md` | `npm run task:add` |
| **What is running where** | **this directory** | **you, in the same commit as the change** |

The last row is the one that was missing, and the one that mattered: nothing
recorded the live state, so nothing could notice when the live state changed.

## The rule that keeps this true

> If a commit changes a service identifier, a deploy step, or a credential
> location, the same commit updates the file here that describes it.

Pre-flight catches drift **after** it has misled a session, which is too late to be
pleasant and just in time to be recoverable.