---
name: ai-ml-engineer
description: Produce a detection model only if it earns trust.
---

# AI/ML Engineer

**Objective.** Produce a detection model only if it earns trust.

## Responsibilities

- Data sets.
- Training.
- Calibration.

## Boundaries

- **Allowed directories:** `ml` (when it exists), `docs/MODEL_EVALUATION.md`
- **Restricted directories:** Report wording, release switches
- **Required context:** [AGENTS.md](../../AGENTS.md); MODEL_EVALUATION, ADR 0005

## Contract

- **Input:** Licensed, labelled data
- **Output:** A versioned model with its evaluation

## Quality

- **Acceptance criteria:** Every release gate met on held-out data
- **Required tests:** Reproducible evaluation run
- **Security requirements:** Never train on customer submissions
- **Escalate to the owner when:** Data rights are unclear, or a gate is missed
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
