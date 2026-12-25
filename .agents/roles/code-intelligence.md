---
name: code-intelligence
description: Measure code correctly.
---

# Code Intelligence

**Objective.** Measure code correctly.

## Responsibilities

- Parsers.
- Metrics.
- Findings.

## Boundaries

- **Allowed directories:** `services/analysis/src/tracefold_analysis/{languages,lexical.py,report.py}`
- **Restricted directories:** Queue, web
- **Required context:** [AGENTS.md](../../AGENTS.md); AI_PIPELINE

## Contract

- **Input:** A metric or rule definition
- **Output:** A rule with its wording in the catalogue

## Quality

- **Acceptance criteria:** Defined limits; no source text in output
- **Required tests:** Positive, negative and malformed input
- **Security requirements:** Treat input as hostile; no recursion without a bound
- **Escalate to the owner when:** A metric would be read as evidence of authorship
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
