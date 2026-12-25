---
name: interface-change
description: Change a page or component in apps/web.
---

# Change a page or component in apps/web

## Steps

1. Use tokens from `globals.css` and native elements first.
2. Design the empty, loading, error and erased states with the main one.
3. Keep server data in TanStack Query, and shareable state in the address.
4. Look at the result in both themes, at 1280 px and at 320 px.

## Required checks

- The flow works by keyboard and focus never falls back to the page body.
- `pnpm build && pnpm test:e2e` passes, including axe.
- Every control does something, and every number comes from the API.

## Stop if

- Colour is the only difference between two states.
- A claim appears that STATUS.md does not support.

## Deliverables

Component, end-to-end test and screenshots if the report changed.

## References

[DESIGN_SYSTEM](../../../docs/DESIGN_SYSTEM.md)
