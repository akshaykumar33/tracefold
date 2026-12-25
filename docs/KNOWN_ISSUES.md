# Known issues and technical debt

## Product limits

- Refactoring supports Python 3.13 syntax only, in two modes. Files are analysed one at a time.
- Reports list at most 500 findings, and give the true total.
- Docstrings count as code lines.
- The interface is in English only. There is no command palette.
- Reports made without an account disappear after 24 hours.
- Someone who already has an account cannot move work from a signed-out browser into it. Only the
  first sign-in after signing up does that.
- An email address cannot be changed.
- Roles are fixed. Custom roles are not built.
- API keys belong to a person. There are no service accounts, so a key stops when its maker leaves.
- Nothing can be bought. The owner sets paid plans with a command. See [BILLING](BILLING.md).
- Clearing cookies gives a visitor a new allowance, and each new organization starts a new trial.
- The billing manager role has nothing to manage until payments exist.

## Operational limits

- Expired source is cleared only while a worker runs. It is unreadable before that.
- IPv6 addresses are rate limited one by one, not by network.
- The parser's memory limit works on Linux only.
- There is no key rotation procedure.
- Email has only been written to files. No SMTP server has been tried, and a message that fails to
  send is not retried.
- Changing `SESSION_SECRET` signs everyone out and invalidates every invitation and API key.
- Session tokens are stored readable. See [ADR 0008](adr/0008-accounts-in-our-database.md).
- Deleting a workspace deletes its audit log.
- `robots.txt` and the sitemap take `APP_URL` at build time.

## Debt

- `infrastructure/docker/compose.yaml` and the CI workflow have never been run.
- Monaco's palette repeats values from `globals.css`.
- No load test exists, so capacity is unknown.
