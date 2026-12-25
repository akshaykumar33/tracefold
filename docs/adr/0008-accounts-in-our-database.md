# ADR 0008: Accounts live in our database, through Better Auth

Accepted, 2026-12-25

## Context

Phase 2 needs sign-up, email confirmation, password reset and a second factor. Writing these by hand
is a known source of security bugs. Tenant isolation already lives in PostgreSQL, and an account must
be tied to it in the same transaction.

## Options

1. **A hosted identity service.** Least code, but it costs money, needs an owner's account, and puts
   people's details with another company before anyone has chosen one.
2. **Better Auth, storing data in our PostgreSQL.** Maintained code for the risky parts. We keep the
   data and can leave later.
3. **Our own implementation.** Full control, and full responsibility for every mistake.

## Decision

Better Auth handles credentials, sessions and the second factor. Everything about workspaces is ours:
memberships, roles, invitations and the audit log. Its own organization feature is not used, because
it would be a second source of truth beside row-level security.

Roles are fixed and defined once, in `packages/contracts/src/workspaces.ts`. The server checks them on
every request, and the interface reads the same table to leave out what would be refused.

## Consequences

- Signing up keeps earlier work: the guest workspace becomes the personal one.
- OAuth, passkeys and single sign-on can be added as plugins, without moving accounts.
- Session tokens are stored readable, because the library does so. The cookie also needs a signature
  made with `SESSION_SECRET`, so a copy of the table alone is not enough to sign in.
- Custom roles need a new table and a change to the permission check. Nothing blocks them.
