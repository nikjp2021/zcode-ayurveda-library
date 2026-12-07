# G.O.A.L. Knowledge Base

The long-form companion to [GOVERNANCE.md](../../GOVERNANCE.md), which is the single
source of truth. Read that first; come here for detail.

Everything here is versioned with the code that deploys, because the workspace
root is not a git repository — knowledge written there is lost to a fresh clone.

| If you want to know… | Read |
|---|---|
| what runs where, and the identifiers | [02-services.md](02-services.md) |
| how to deploy | [03-deploy-runbook.md](03-deploy-runbook.md) |
| what has already gone wrong once | [04-traps.md](04-traps.md) |
| which credential file holds what | [05-credentials.md](05-credentials.md) |
| how governance is enforced | [06-governance.md](06-governance.md) |
| the architecture | [01-architecture.md](01-architecture.md) |
| how the AI and data layers work, from the code | [07-ai-and-data.md](07-ai-and-data.md) |
| how ASK AI decides what to answer, and every edge case | [08-goal-chat.md](08-goal-chat.md) |
| how every record is classified against the curator glossary | [docs/curation/corpus-classification.md](../curation/corpus-classification.md) |

`npm run preflight` compares GOVERNANCE.md's LIVE STATE block against the live
services and fails when they disagree — so this directory is checked for existence,
and the root file is checked for truth.

## Last brought up to date

2026-12-04. The archive (publication and post-date axes), carousel slots, and the
Astro post date all post-date §04's original list; the traps added since are in
GOVERNANCE.md §9's short list and the commit that introduced them.
