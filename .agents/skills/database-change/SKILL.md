---
name: database-change
description: Change the PostgreSQL schema safely.
---

# Change the PostgreSQL schema safely

## Steps

1. Edit `packages/database/src/schema.ts`. Use `NOT NULL`, checks and composite foreign keys that include `workspace_id`.
2. Run `pnpm --filter @tracefold/database exec drizzle-kit generate` and read the SQL.
3. For a tenant table, add by hand: `ENABLE ROW LEVEL SECURITY`, a workspace policy, and column-level grants.
4. Add cases to `test/isolation.test.ts`: another workspace, no workspace, and a forbidden column.
5. Run `pnpm db:migrate` twice. The second run must change nothing.

## Required checks

- The version already running works with the new schema.
- Queries that filter or sort have an index, confirmed with `EXPLAIN`.

## Stop if

- A released migration was edited. Add a new one instead.
- A column was renamed or dropped in the same release that stops using it.
- A service was given the owner role to get past a permission error.

## Deliverables

Schema, migration, isolation tests and an updated DATABASE.md.

## References

[DATABASE](../../../docs/DATABASE.md), [ADR 0007](../../../docs/adr/0007-tenancy-from-the-start.md)
