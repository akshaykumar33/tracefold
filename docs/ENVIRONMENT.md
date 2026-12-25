# Environment variables

Both services validate these when they start and name any that are wrong, without printing values.

## Web server

| Variable                   | Required                   | Default        | Meaning                                                                         |
| -------------------------- | -------------------------- | -------------- | ------------------------------------------------------------------------------- |
| `APP_ENV`                  | yes                        |                | `local`, `test`, `development`, `preview`, `staging` or `production`            |
| `APP_URL`                  | yes                        |                | Public address. HTTPS in production. Also set it when building, for the sitemap |
| `DATABASE_URL`             | yes                        |                | Connection as `tracefold_app`                                                   |
| `SOURCE_ENCRYPTION_KEY`    | yes                        |                | 32 random bytes, base64                                                         |
| `SOURCE_ENCRYPTION_KEY_ID` | yes                        |                | Name of that key, stored with each row                                          |
| `SESSION_SECRET`           | yes                        |                | 32 random bytes, base64                                                         |
| `SOURCE_TTL_MINUTES`       | no                         | 60             | 1 to 1440                                                                       |
| `SUBMISSIONS_PER_HOUR`     | no                         | 60             | Per client address                                                              |
| `CLIENT_IP_HEADER`         | production                 |                | Header in which the trusted proxy puts the client address                       |
| `SMTP_URL`                 | outside `local` and `test` |                | Mail server, such as `smtps://user:password@host:465`                           |
| `EMAIL_FROM`               | no                         | Local sender   | Sender of every message                                                         |
| `EMAIL_OUTBOX`             | no                         | `.data/outbox` | Folder for messages when there is no `SMTP_URL`                                 |

Without `CLIENT_IP_HEADER`, all visitors share one rate limit, including the one for signing in.

## Worker

`SOURCE_ENCRYPTION_KEY` and `SOURCE_ENCRYPTION_KEY_ID` must match the web server.

| Variable                       | Required | Default | Meaning                               |
| ------------------------------ | -------- | ------- | ------------------------------------- |
| `DATABASE_WORKER_URL`          | yes      |         | Connection as `tracefold_worker`      |
| `JOB_TIMEOUT_SECONDS`          | no       | 20      | Deadline for one job                  |
| `POLL_INTERVAL_SECONDS`        | no       | 0.5     | Wait between checks of an empty queue |
| `MAINTENANCE_INTERVAL_SECONDS` | no       | 30      | Wait between maintenance runs         |

## Migrations and tests

`DATABASE_OWNER_URL` is for migrations only. Tests use `TEST_DATABASE_URL`,
`TEST_DATABASE_OWNER_URL` and `TEST_DATABASE_WORKER_URL`, which default to the local cluster.
