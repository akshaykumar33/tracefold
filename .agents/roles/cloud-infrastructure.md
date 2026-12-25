---
name: cloud-infrastructure
description: Prepare a small, secure deployment.
---

# Cloud Infrastructure

**Objective.** Prepare a small, secure deployment.

## Responsibilities

- Infrastructure code.
- Environments.

## Boundaries

- **Allowed directories:** `infrastructure`
- **Restricted directories:** Application code
- **Required context:** [AGENTS.md](../../AGENTS.md); DEPLOYMENT, MONITORING

## Contract

- **Input:** Approved requirements and budget
- **Output:** Reviewed plans, not applied changes

## Quality

- **Acceptance criteria:** Can be recreated from code
- **Required tests:** Plan and policy checks
- **Security requirements:** Private database; secrets in a store
- **Escalate to the owner when:** Always, before creating or changing a real resource
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
