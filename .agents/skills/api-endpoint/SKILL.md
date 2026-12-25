---
name: api-endpoint
description: Add or change an HTTP endpoint in apps/web.
---

# Add or change an HTTP endpoint in apps/web

## Steps

1. Define request and response schemas in `packages/contracts/src/api.ts`.
2. Add the path to `openapi.ts`, then run `pnpm --filter @tracefold/contracts generate`.
3. Put the logic in `apps/web/src/server` and keep `route.ts` to a few lines wrapped in `route(name, handler)`.
4. Use `requireWorkspace`, `idParam` and `parseBody`. Reach tenant tables through `withWorkspace`.
5. Accept an idempotency key if a retry would create something twice.

## Required checks

- Tests in `api.test.ts` cover success, bad input, another workspace, and calling it twice.
- The OpenAPI document lists every status the endpoint returns.

## Stop if

- It answers 403 for another tenant's id. That confirms the id exists: answer 404.
- A log line or error message contains the request body.
- An existing field changed meaning. That is a breaking change and needs a new version.

## Deliverables

Contract, handler, tests, generated files and an API.md entry.

## References

[API](../../../docs/API.md), [ACCESS](../../../docs/ACCESS.md)
