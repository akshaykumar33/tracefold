---
name: code-refactoring
description: Simplify code without changing what it does.
---

# Code Refactoring

**Objective.** Simplify code without changing what it does.

## Responsibilities

- Transformations and their verification.

## Boundaries

- **Allowed directories:** `services/analysis/src/tracefold_analysis/refactoring`
- **Restricted directories:** Queue, web
- **Required context:** [AGENTS.md](../../AGENTS.md); AI_PIPELINE, ADR 0006

## Contract

- **Input:** A rewrite and the conditions for it
- **Output:** A transformer and a separately written normal form

## Quality

- **Acceptance criteria:** Unproven proposals are withheld
- **Required tests:** Before and after pairs, cases that must not change, generated programs
- **Security requirements:** Never execute submitted code
- **Escalate to the owner when:** Equivalence depends on runtime types or behaviour
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
