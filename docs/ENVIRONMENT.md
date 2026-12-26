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
| `AI_ASSIST_PROVIDER`       | no                         | Off            | Offers the mode described under [AI assistance](#ai-assistance)                 |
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

## AI assistance

Off by default. Setting a provider lets people choose a refactoring mode that sends their code to that
company. Each request is billed to the owner of the API key. See [DATA_RETENTION](DATA_RETENTION.md).

| Variable             | Read by        | Default                            | Meaning                  |
| -------------------- | -------------- | ---------------------------------- | ------------------------ |
| `AI_ASSIST_PROVIDER` | web and worker | Off                                | `openai` or `anthropic`  |
| `OPENAI_API_KEY`     | worker         |                                    | Required for `openai`    |
| `ANTHROPIC_API_KEY`  | worker         |                                    | Required for `anthropic` |
| `AI_ASSIST_MODEL`    | worker         | `gpt-6.2-sol` or `claude-opus-5-6` | The model to ask         |

**Always set the same provider in both.** The web server tells people where their code goes, and the
worker sends it. Give the key to the worker only.

## Migrations and tests

`DATABASE_OWNER_URL` is for migrations only. Tests use `TEST_DATABASE_URL`,
`TEST_DATABASE_OWNER_URL` and `TEST_DATABASE_WORKER_URL`, which default to the local cluster.
