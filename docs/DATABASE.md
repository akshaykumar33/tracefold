# Database

PostgreSQL 17 or later. The schema is `packages/database/src/schema.ts`; policies, grants, triggers
and `run_maintenance()` are in `migrations/0001_security.sql`.

```mermaid
erDiagram
  workspaces ||--o{ guest_sessions : "is opened by"
  workspaces ||--o{ source_artifacts : owns
  source_artifacts |o--o{ source_artifacts : "parent of refactored copy"
  source_artifacts ||--o{ jobs : "is input to"
  jobs ||--o| analyses : produces
  jobs ||--o| refactorings : produces
  source_artifacts ||--o{ analyses : "is analysed by"
  analyses ||--o{ refactorings : "is basis of"
  workspaces ||--o{ idempotency_keys : owns
```

`rate_limits` stands alone, keyed by a hash of the client address.

## Rules the database enforces

- Rows in tenant tables are visible only when `app.workspace_id` matches.
- Jobs start as `QUEUED` and follow the state machine in [ARCHITECTURE](ARCHITECTURE.md#job-states).
- Stored source can be erased, never replaced.
- Each role can change only the columns it needs. See [ACCESS](ACCESS.md#database-roles).

## Maintenance

The worker calls `run_maintenance()` every 30 seconds. It expires overdue jobs, requeues jobs whose
lease lapsed, erases expired source, and deletes expired guest workspaces, idempotency keys and rate
limit windows.

## Changing the schema

1. Edit `schema.ts`, then run `pnpm --filter @tracefold/database exec drizzle-kit generate`.
2. Read the generated SQL. Add policies, grants and triggers by hand.
3. Add a case to `packages/database/test/isolation.test.ts`.
4. Run `pnpm db:migrate`.

Migrations run before the new code starts, so each must work with the version already running: add
first, remove in a later release. There are no down migrations; a mistake is fixed by a new one.
