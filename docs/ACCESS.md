# Authentication, authorization and tenancy

## Implemented

**Authentication.** There are no accounts. The first submission creates a workspace and a session
that lasts 24 hours. The cookie holds 256 random bits, and the database stores only a keyed hash. It
is `HttpOnly` and `SameSite=Lax`, and uses `Secure` with the `__Host-` prefix on HTTPS.

**Authorization.** A session can use everything in its own workspace and nothing else. There are no
roles, because a workspace has one user.

**Tenancy.** Each request runs in a transaction that sets `app.workspace_id`. Row-level security
compares it with every tenant row. If application code forgets to filter, the query returns nothing.

**Cross-site requests.** Writes with an `Origin` other than `APP_URL` are refused.

## Database roles

| Role               | Used by    | Can                                                        |
| ------------------ | ---------- | ---------------------------------------------------------- |
| `tracefold_owner`  | Migrations | Change the schema. Never given to a running service        |
| `tracefold_app`    | Web server | Use tenant rows under row-level security                   |
| `tracefold_worker` | Worker     | See every queue row, and one workspace's content at a time |

Neither service role owns a table or can bypass row-level security.

## Planned for Phase 2

Accounts, organizations, invitations, roles and an audit log. The `workspaces.kind` column already
allows `personal` and `organization`. Nothing else has been built.
