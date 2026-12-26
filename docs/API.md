# API

The reference is generated from `packages/contracts`: run the app and open
`/api/v1/openapi.json`. This page covers what the reference cannot show.

## Endpoints

| Method and path                           | Does                                                |
| ----------------------------------------- | --------------------------------------------------- |
| `GET /api/v1/languages`                   | Lists languages and what each supports              |
| `POST /api/v1/analyses`                   | Submits code. Answers `202` with the analysis       |
| `GET /api/v1/analyses`                    | Lists the workspace's analyses, newest first        |
| `GET /api/v1/analyses/{id}`               | Status, and the report when finished                |
| `POST /api/v1/analyses/{id}/cancel`       | Cancels unfinished work                             |
| `GET /api/v1/analyses/{id}/source`        | The source, while it is kept                        |
| `DELETE /api/v1/analyses/{id}/source`     | Erases the source and every refactored copy         |
| `POST /api/v1/analyses/{id}/refactorings` | Proposes a refactoring. Answers `202`               |
| `GET /api/v1/refactorings/{id}`           | Status, edits, checks and proposed code             |
| `POST /api/v1/refactorings/{id}/decision` | Records `accepted` or `rejected`, once              |
| `GET /api/v1/me`                          | Who is signed in, and their workspaces              |
| `POST /api/v1/workspaces`                 | Creates an organization                             |
| `PATCH`, `DELETE /api/v1/workspaces/{id}` | Renames or deletes it                               |
| `POST /api/v1/workspaces/{id}/select`     | Makes it the active workspace in this browser       |
| `GET /api/v1/workspaces/{id}/members`     | Lists members                                       |
| `PATCH`, `DELETE …/members/{userId}`      | Changes a role, or removes someone                  |
| `GET`, `POST …/invitations`               | Lists or sends invitations                          |
| `DELETE …/invitations/{invitationId}`     | Withdraws one                                       |
| `GET`, `POST …/roles`                     | Lists or defines custom roles                       |
| `PUT`, `DELETE …/roles/{roleId}`          | Changes or deletes one                              |
| `GET`, `POST …/api-keys`                  | Lists or creates API keys                           |
| `DELETE …/api-keys/{keyId}`               | Revokes one                                         |
| `GET …/audit-events`                      | Changes to the workspace, newest first              |
| `POST /api/v1/invitations/preview`        | What an invitation offers                           |
| `POST /api/v1/invitations/accept`         | Joins the workspace                                 |
| `GET /api/v1/usage`                       | The active workspace's plan, and what is left of it |

Signing up and in happens at `/api/auth/*`, which [Better Auth](https://better-auth.com/docs) defines.
Its errors have a different shape: `{ "code", "message" }`.

Refactoring modes are `minimal`, `idiomatic` and `assisted`. The last one sends the source to the operator's AI provider,
and answers `422` where the operator has not turned it on.

`GET /api/health/live` says the process is up. `GET /api/health/ready` also checks the database.

## Example with a key

Create a key on the workspace page. The page `/docs/api` explains this for customers.

```sh
curl -s http://localhost:3100/api/v1/usage -H "Authorization: Bearer $TRACEFOLD_KEY"
```

## Example without an account

```sh
curl -s -c cookies.txt http://localhost:3100/api/v1/analyses \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: first-analysis' \
  -d '{"language":"python","source":"def f(x):\n    return x\n","declaration":{"kind":"no_ai"}}'
```

Then poll `GET /api/v1/analyses/{id}` with `-b cookies.txt` until `status` is `SUCCEEDED`, `FAILED`,
`CANCELLED` or `EXPIRED`.

## Conventions

- **Identity.** Signing in sets an `HttpOnly` cookie. Without an account, the first submission sets one
  for a 24-hour workspace. A program sends `Authorization: Bearer` with an API key instead.
- **API keys.** A key works on usage, analyses and refactorings, in its own workspace. Everything else
  answers `403`. A wrong key answers `401`, even if the request also has a valid cookie. See
  [ACCESS](ACCESS.md#api-keys).
- **Active workspace.** New analyses and the list use the workspace chosen last. Everything else
  follows the resource, so a link works whichever workspace is active.
- **Permissions.** `allowed_actions` on an analysis lists what the caller may do. See
  [ACCESS](ACCESS.md#roles).
- **Roles.** To give a custom role, send `"role": "custom"` with its `custom_role_id`. Replies carry
  `role_name` and `permissions` for every kind of role.
- **Lists.** Send `limit` and the previous reply's `next_cursor` as `cursor`. It is null on the last page.
- **Isolation.** Another workspace's resource answers `404`, the same as one that does not exist.
- **Idempotency.** `Idempotency-Key` is optional on both submission endpoints: 8 to 128 visible
  characters. The same key and body return the original. The same key with a different body answers
  `409 idempotency_key_reused`.
- **Limits.** 100,000 bytes of source, 60 submissions per hour per address by default. `429` carries
  `Retry-After`.
- **Plans.** Each accepted submission counts against the workspace's plan. `402` means it is used up,
  or that every seat is taken. Work that fails or is cancelled is given back. See [BILLING](BILLING.md).
- **Request id.** Every response has `X-Request-Id`, and errors repeat it.

## Errors

```json
{
  "error": {
    "code": "invalid_request",
    "message": "Some fields are missing or invalid.",
    "request_id": "8d3f0b0e-6c55-4a53-9a53-3b1e7c1f4a11",
    "issues": [{ "path": "source", "message": "Source is empty." }]
  }
}
```

Branch on `code`, never on `message`.

| Status | Codes                                                                       |
| ------ | --------------------------------------------------------------------------- |
| 400    | `invalid_request`                                                           |
| 401    | `sign_in_required`, `invalid_api_key`                                       |
| 402    | `plan_limit_reached`                                                        |
| 403    | `cross_origin_request`, `forbidden`                                         |
| 404    | `not_found`                                                                 |
| 409    | `conflict`, `idempotency_key_reused`                                        |
| 410    | `source_unavailable`                                                        |
| 413    | `payload_too_large`                                                         |
| 422    | `unsupported_language`, `refactoring_unsupported`, `assistance_unavailable` |
| 429    | `rate_limited`                                                              |
| 500    | `internal_error`                                                            |
| 503    | `service_unavailable`                                                       |
