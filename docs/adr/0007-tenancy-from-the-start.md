# ADR 0007: Tenant isolation is enforced by the database

Accepted, 2026-12-25

## Context

Workspaces arrive with accounts in Phase 2, but data exists now. One forgotten `WHERE` clause would
expose another customer's code.

## Decision

Every visitor gets a workspace, even anonymous ones. Tenant tables have row-level security keyed on a
transaction-local setting. The web and worker roles own nothing and cannot bypass it. Application
code reaches tenant tables only through `withWorkspace`.

## Consequences

A query without a workspace returns nothing instead of everything. Accounts can be added without
moving data. The worker's role can see all queue rows, because it must choose between them.
