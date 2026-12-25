# Local setup

## Requirements

- Node 24 and pnpm 10
- [uv](https://docs.astral.sh/uv/getting-started/installation/), which installs Python 3.13 itself
- PostgreSQL 17+ binaries, or Docker

## Start

```sh
pnpm install
pnpm run setup
pnpm db:start
pnpm db:migrate
pnpm dev
```

`pnpm run setup` never overwrites an existing `.env`. `pnpm db:start` creates a private cluster in
`.data/` on `127.0.0.1:5442` and leaves any other PostgreSQL alone. Stop it with `pnpm db:stop`.

To use Docker, run `pnpm db:up` instead. Use one or the other, because they share the port.

## Signing up locally

No mail server is needed. Each message is written to `.data/outbox` as a small JSON file. Open the
newest one and follow its link.

## Common problems

| Symptom                                 | Cause and fix                                                   |
| --------------------------------------- | --------------------------------------------------------------- |
| `uv is not on PATH`                     | Reopen the terminal after installing uv                         |
| `initdb not found`                      | Set `PG_BIN` to PostgreSQL's `bin` folder                       |
| `role "tracefold_app" does not exist`   | The database was not created by `db:start` or `db:up`           |
| A report stays on "Analyzing your code" | The worker is not running. Use `pnpm dev`, not only the web app |
| Pages fail after pulling a new version  | The database is behind. Run `pnpm db:migrate`                   |
| Submissions answer `429`                | The hourly limit. Raise `SUBMISSIONS_PER_HOUR` in `.env`        |
| Source cannot be decrypted              | `SOURCE_ENCRYPTION_KEY` changed. Old source is unreadable       |
| Tests fail with connection timeouts     | The computer is overloaded. Run fewer things at once            |
