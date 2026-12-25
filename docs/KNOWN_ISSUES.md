# Known issues and technical debt

## Product limits

- Refactoring supports Python 3.13 syntax only, in two modes. Files are analysed one at a time.
- Reports list at most 500 findings, and give the true total.
- Docstrings count as code lines.
- The interface is in English only. There is no command palette.
- Reports disappear after 24 hours, because there are no accounts.

## Operational limits

- Expired source is cleared only while a worker runs. It is unreadable before that.
- IPv6 addresses are rate limited one by one, not by network.
- The parser's memory limit works on Linux only.
- There is no key rotation procedure.
- `robots.txt` and the sitemap take `APP_URL` at build time.

## Debt

- `infrastructure/docker/compose.yaml` and the CI workflow have never been run.
- Monaco's palette repeats values from `globals.css`.
- No load test exists, so capacity is unknown.
