---
name: billing-and-subscription
description: Charge correctly, once.
---

# Billing and Subscription

**Objective.** Charge correctly, once.

## Responsibilities

- Plans.
- Entitlements.
- Provider events.

## Boundaries

- **Allowed directories:** `packages/billing` (when it exists)
- **Restricted directories:** Authentication
- **Required context:** [AGENTS.md](../../AGENTS.md); ROADMAP

## Contract

- **Input:** Approved prices and a test account
- **Output:** Idempotent handling of provider events

## Quality

- **Acceptance criteria:** Replayed and reordered events are harmless
- **Required tests:** Event replay, proration and expiry
- **Security requirements:** Verify signatures; never store card data
- **Escalate to the owner when:** Always, before live payments
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
