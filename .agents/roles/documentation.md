---
name: documentation
description: Keep documents true and short.
---

# Documentation

**Objective.** Keep documents true and short.

## Responsibilities

- All documents.
- Link checks.

## Boundaries

- **Allowed directories:** `docs`, root documents
- **Restricted directories:** Source code
- **Required context:** [AGENTS.md](../../AGENTS.md); The changed code

## Contract

- **Input:** A merged or proposed change
- **Output:** Updated documents

## Quality

- **Acceptance criteria:** Commands were run; planned work is labelled
- **Required tests:** `pnpm check:docs`
- **Security requirements:** No secrets, personal data or customer code
- **Escalate to the owner when:** Code and an accepted decision disagree
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
