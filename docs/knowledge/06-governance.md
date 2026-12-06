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

## The hooks, and how they are tested

Three git hooks ship in `D:/Kimi/Zcode-SSG-library/.githooks`, and git is pointed
at them with `core.hooksPath` — set on the prototype repo, not the workspace root,
which is not a repository at all.

| Hook | What it does |
| --- | --- |
| `pre-commit` | checks the required files exist, runs `tsc --noEmit` in the deployable project, validates the memory links and the ADR sequence |
| `post-commit` | runs `scripts/record-session.mjs`, which derives the entry from the commits themselves and advances the cursor |
| `pre-push` | typechecks and memory-checks before code leaves the machine, and warns when the newest session entry lags HEAD |

A hook that has never failed is indistinguishable from one that was never
installed, so `scripts/test-hooks.mjs` runs all three and reports each exit code,
and — the half that is usually skipped — **breaks the tree on purpose** and checks
that the commit is refused. Its result on 2026-12-06, from a clean tree:

```
✓ core.hooksPath points at the shipped hooks
✓ pre-commit is present and executable
✓ post-commit is present and executable
✓ pre-push is present and executable
✓ pre-commit runs and exits 0
✓ pre-push runs and exits 0
✓ post-commit fired on the test commit
✓ post-commit wrote a new session entry   15 → 16 entries
✓ the entry records the test commit
✓ the cursor advanced
✓ the entry was derived, not hand-written
✓ pre-commit refuses a broken TypeScript build
✓ the refused commit is not in the log
✓ the tree is restored after the refusal

14/14 checks passed — all green
```

Writing that test found two faults worth recording, both of which are now fixed:

1. **`git config core.hooksPath` read from the wrong directory returns nothing.**
   The workspace root is not a git repository, so reading the setting there reads
   as "unset" even though it is set. Read it from the repo that owns it.
2. **`HEAD~1` is not a safe rewind.** The first version of the test rewound with
   `HEAD~1` after a commit it had not confirmed — so when the commit itself
   failed, the rewind removed a real commit instead. Rewind to a recorded hash,
   and only when the commit succeeded.

And a Windows trap that cost a cycle: `execSync` runs `cmd.exe`, where
`2>/dev/null || true` is not syntax, so a cleanup command written with bash
redirection silently never ran. Keep shell redirection out of anything this
repo runs on Windows.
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

## The flights are runnable, and they can fail

Both were checked by running them, not by reading them.

**Preflight** (`npm run preflight`) — 14 checks, and it found two things worth
having found: the 6.6 MB generated index riding along inside `dist/` on every
deploy, and the pending-judgement backlog. Its newest check,
`live: deployment status`, asks the deployment itself rather than the local
credential files — the distinction that mattered when the Pages secrets were
wiped and every local check stayed green while Ask AI was down.

**Postflight** (`npm run postflight`) — it was *interactive only*, so every
unattended run blocked on `read` and never finished; and it had no live check of
any kind, so it recorded success over a broken site. Now, when nothing is typed
into it, it derives the entry from git, checks the deployment, and refuses to
report success when a service is down.

Proved in both directions rather than assumed:

```
unhealthy deployment → the site reports a service down
                          zilliz = secrets not set
                          generation = secret not set
                        The deployment is not healthy — see above.    exit 1

healthy deployment   → all services report ok                        exit 0
```

One caveat found while proving it: the check first grepped for `"ok":true`, which
matches *any* healthy service on a board with two down — a guard that reports
green is worse than no guard. It now fails on the top-level flag, which the
endpoint sets to `okCount === checked`.
## The rule that keeps this true

> If a commit changes a service identifier, a deploy step, or a credential
> location, the same commit updates the file here that describes it.

Pre-flight catches drift **after** it has misled a session, which is too late to be
pleasant and just in time to be recoverable.