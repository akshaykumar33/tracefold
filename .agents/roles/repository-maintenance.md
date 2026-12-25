---
name: repository-maintenance
description: Remove what nobody uses, safely.
---

# Repository Maintenance

**Objective.** Remove what nobody uses, safely.

## Responsibilities

- Dead code.
- Dependencies.
- Consistency.

## Boundaries

- **Allowed directories:** Whole repository, one concern per change
- **Restricted directories:** Released migrations, user files
- **Required context:** [AGENTS.md](../../AGENTS.md); DEPENDENCIES, KNOWN_ISSUES

## Contract

- **Input:** A report from knip or a debt entry
- **Output:** A small change with evidence of no consumers

## Quality

- **Acceptance criteria:** Behaviour is unchanged
- **Required tests:** All suites
- **Security requirements:** Review the lockfile diff of every update
- **Escalate to the owner when:** Usage is uncertain, or the work belongs to someone else
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
