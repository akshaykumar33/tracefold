# Database

PostgreSQL 17 or later. The schema is `packages/database/src/schema.ts`; policies, grants, triggers
and `run_maintenance()` are in the `*_security.sql` migrations.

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
  users ||--o{ sessions : "signs in with"
  users ||--o{ identities : "proves who they are with"
  users ||--o| two_factors : "may add"
  users |o--o| workspaces : "has a personal"
  users ||--o{ workspace_members : is
  workspaces ||--o{ workspace_members : has
  workspaces ||--o{ invitations : sends
  workspaces ||--o{ audit_events : records
  workspaces ||--o{ custom_roles : defines
  custom_roles |o--o{ workspace_members : "may describe"
  custom_roles |o--o{ invitations : "may offer"
  workspace_members ||--o{ api_keys : makes
  workspaces ||--o| subscriptions : "may pay with"
  workspaces ||--o{ usage_counters : "counts work in"
```

`rate_limits` stands alone, keyed by a hash of what is being limited. So does `verifications`, which
holds pending confirmations and resets.

## Rules the database enforces

- Rows in tenant tables are visible only when `app.workspace_id` matches.
- Jobs start as `QUEUED` and follow the state machine in [ARCHITECTURE](ARCHITECTURE.md#job-states).
- Stored source can be erased, never replaced.
- A workspace keeps at least one owner.
- Work whose job fails, is cancelled or expires is given back to the plan, once.
- The web server can read subscriptions and never write them.
- A custom role belongs to its workspace, and cannot allow deleting it or defining roles.
- An API key belongs to a membership and is deleted with it. The web server cannot change one.
- `workspaces_of()`, `workspace_of_resource()` and `use_api_key()` are the only ways to look across
  workspaces. The first two answer only for the member asked about, and the last only to the hash of a
  valid key.
- Each role can change only the columns it needs. See [ACCESS](ACCESS.md#database-roles).

## Maintenance

The worker calls `run_maintenance()` every 30 seconds. It expires overdue jobs, requeues jobs whose
lease lapsed, erases expired source, and deletes expired guest workspaces, sessions, confirmations,
invitations, idempotency keys and rate limit windows.

## Changing the schema

1. Edit `schema.ts`, then run `pnpm --filter @tracefold/database exec drizzle-kit generate`.
2. Read the generated SQL. Add policies, grants and triggers by hand.
3. Add a case to `packages/database/test/isolation.test.ts`.
4. Run `pnpm db:migrate`.

Migrations run before the new code starts, so each must work with the version already running: add
first, remove in a later release. There are no down migrations; a mistake is fixed by a new one.
