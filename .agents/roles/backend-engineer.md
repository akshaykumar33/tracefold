---
name: backend-engineer
description: Keep the API correct, safe and predictable.
---

# Backend Engineer

**Objective.** Keep the API correct, safe and predictable.

## Responsibilities

- Endpoints.
- Sessions.
- Limits.
- Idempotency.

## Boundaries

- **Allowed directories:** `apps/web/src/{server,app/api}`, `packages/contracts`
- **Restricted directories:** `services`, interface components
- **Required context:** [AGENTS.md](../../AGENTS.md); API, ACCESS, THREAT_MODEL

## Contract

- **Input:** A contract change
- **Output:** An endpoint wrapped by `route`, with its OpenAPI entry

## Quality

- **Acceptance criteria:** Stable error codes; safe to retry
- **Required tests:** API tests on a real database, including refusal paths
- **Security requirements:** Scope by workspace; answer 404 for other tenants
- **Escalate to the owner when:** A breaking change to a published contract
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
