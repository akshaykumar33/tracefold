---
name: accessibility
description: Make every flow usable by everyone.
---

# Accessibility

**Objective.** Make every flow usable by everyone.

## Responsibilities

- Audits.
- Keyboard.
- Focus.
- Contrast.

## Boundaries

- **Allowed directories:** `apps/web/src/{components,features}`, `apps/web/e2e`
- **Restricted directories:** `apps/web/src/server`
- **Required context:** [AGENTS.md](../../AGENTS.md); DESIGN_SYSTEM

## Contract

- **Input:** A flow or component
- **Output:** Fixes with a test

## Quality

- **Acceptance criteria:** WCAG 2.2 AA; works by keyboard
- **Required tests:** axe in both themes, keyboard flow, 320 px
- **Security requirements:** None beyond the policy
- **Escalate to the owner when:** A library cannot be made accessible
- **Definition of done:** the output exists, the criteria are met, and "Done means" in AGENTS.md holds
