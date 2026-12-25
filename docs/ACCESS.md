# Authentication, authorization and tenancy

## Visitors without an account

The first submission creates a workspace and a session that lasts 24 hours. The cookie holds 256
random bits, and the database stores only a keyed hash. Signing up turns this workspace into the
person's own, so nothing is lost.

## Accounts

[Better Auth](adr/0008-accounts-in-our-database.md) serves `/api/auth/*`.

- Passwords have at least 12 characters and are hashed with scrypt.
- An address must be confirmed before signing in. Links work for one hour.
- Resetting a password signs out every browser. Changing it signs out the others.
- A second factor is optional: codes from an app, and single-use backup codes.
- Sessions last 7 days and are renewed daily with use.
- Sign-in, sign-up and email are limited by address and by account. Replies do not say whether an
  account exists.

Cookies are `HttpOnly` and `SameSite=Lax`, and `Secure` on HTTPS. Writes with an `Origin` other than
`APP_URL` are refused.

## Roles

A person can belong to several workspaces, with one role in each.

| May                            | Owner | Administrator | Developer | Reviewer | Viewer | Billing manager |
| ------------------------------ | ----- | ------------- | --------- | -------- | ------ | --------------- |
| See members                    | yes   | yes           | yes       | yes      | yes    | yes             |
| Read reports                   | yes   | yes           | yes       | yes      | yes    |                 |
| Read source                    | yes   | yes           | yes       | yes      |        |                 |
| Decide on refactorings         | yes   | yes           | yes       | yes      |        |                 |
| Submit code, refactor, erase   | yes   | yes           | yes       |          |        |                 |
| Create API keys                | yes   | yes           | yes       |          |        |                 |
| Manage members, see activity   | yes   | yes           |           |          |        |                 |
| Rename the workspace           | yes   | yes           |           |          |        |                 |
| Define custom roles            | yes   | yes           |           |          |        |                 |
| Delete it, or appoint an owner | yes   |               |           |          |        |                 |

### Custom roles

An organization can define up to 20 roles from the same permissions. Two can never be part of one:
deleting the workspace, and defining roles. A constraint in the database refuses them as well.

- A permission brings what it needs. Deciding on refactorings includes reading the source, for example.
- **Nobody can give, change or remove a role that allows more than their own.** Without this rule, managing
  members would be a way to gain everything else. It is also why only an owner can appoint an owner.
- A change applies to everyone with the role on their next request, and to their API keys.
- A role that a member or a pending invitation has cannot be deleted.

`permissionsOf` in `apps/web/src/server/roles.ts` is the only place that turns a role into permissions.

A workspace always keeps an owner. A database trigger enforces this, even when two leave at once.

Invitations are for one address, work once, and expire after 7 days. The token is stored as a hash
and travels in the part of the link that browsers do not send to servers.

## API keys

A key lets a program act for the member who made it, in one workspace.

- It has 256 random bits and starts with `tracefold_`, so a leak is easy to recognise. It is shown once
  and stored as a keyed hash.
- It is for reading, or for reading, submitting, refactoring and erasing. The member's current role
  limits it further, so a demotion takes effect at once.
- It cannot see or manage members, settings, accounts or keys. A stolen key cannot make another one.
- It expires after 30, 90 or 365 days, and is deleted when the member leaves.
- Members see and revoke their own keys. Whoever manages members sees and can revoke everyone's.
- Creating and revoking are in the activity log. A member can have 20 keys in a workspace.

[ADR 0010](adr/0010-api-keys-act-for-a-member.md) has the reasons.

## Tenancy

`requireAccess` in `apps/web/src/server/access.ts` finds the workspace a resource belongs to and
checks the caller's role there. A resource outside the caller's workspaces answers `404`.

Each request then runs in a transaction that sets `app.workspace_id`. Row-level security compares it
with every tenant row. If application code forgets to filter, the query returns nothing.

## Database roles

| Role               | Used by    | Can                                                        |
| ------------------ | ---------- | ---------------------------------------------------------- |
| `tracefold_owner`  | Migrations | Change the schema. Never given to a running service        |
| `tracefold_app`    | Web server | Use tenant rows under row-level security                   |
| `tracefold_worker` | Worker     | See every queue row, and one workspace's content at a time |

Neither service role owns a table or can bypass row-level security. The web role can read the account
tables, which belong to no workspace. The worker cannot.

## Not built

OAuth, single sign-on and passkeys.
