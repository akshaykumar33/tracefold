# Status

Last updated 2026-12-26. Everything runs locally and in CI only. There is no staging or production.

**Levels:** Planned, Implemented, Locally tested (automated tests of the part), Integration tested
(automated tests with a real browser, API, worker and database), Staging verified, Production
verified, Blocked.

## Features

| Feature                                          | Level                      |
| ------------------------------------------------ | -------------------------- |
| Submit code by pasting or opening a file         | Integration tested         |
| Structure report for Python and TypeScript       | Integration tested         |
| Structure report for JavaScript, JSX and TSX     | Locally tested             |
| Declared, unknown and unavailable authorship     | Integration tested         |
| Python refactoring, `idiomatic` and `minimal`    | Integration tested         |
| Refactoring with AI, only against a stand-in     | Locally tested             |
| Diff, accept, download as a file or patch        | Integration tested         |
| Reject, copy                                     | Implemented                |
| Erase source                                     | Integration tested         |
| Source expiry                                    | Locally tested             |
| Cancel an analysis                               | Locally tested             |
| Anonymous workspaces and isolation               | Integration tested         |
| Rate limits and idempotent submission            | Locally tested             |
| Command palette                                  | Integration tested         |
| Landing page demos                               | Integration tested         |
| Light and dark themes, keyboard use, 320 px      | Integration tested         |
| Public pages, sitemap, OpenAPI document          | Implemented                |
| CI workflow                                      | Integration tested         |
| Docker Compose database                          | Integration tested, in CI  |
| AI likelihood                                    | Planned                    |
| Recorded provenance from editors or repositories | Planned                    |
| Sign up, confirm email, sign in, reset password  | Integration tested         |
| Two-factor sign-in with backup codes             | Integration tested         |
| Keeping work done before signing up              | Integration tested         |
| Report history                                   | Integration tested         |
| Organizations, invitations, six roles, switching | Integration tested         |
| Audit log                                        | Integration tested         |
| Changing a password, signing out other browsers  | Locally tested             |
| Deleting an account or workspace                 | Integration tested         |
| Plan limits on analyses and refactorings         | Integration tested         |
| Seat limits, trial, usage display, pricing page  | Integration tested         |
| Setting a plan by command                        | Locally tested             |
| Email through an SMTP server                     | Implemented, never run     |
| OAuth sign-in                                    | Blocked: needs credentials |
| API keys and the API guide                       | Integration tested         |
| Custom roles                                     | Integration tested         |
| Single sign-on                                   | Planned                    |
| Payments and invoices                            | Blocked: needs a provider  |
| Integrations, admin, deployment                  | Planned                    |

## Latest results

Run on Windows 11, Node 24.14, Python 3.13 and PostgreSQL 18. The same checks pass in GitHub Actions on
Linux, with the Docker Compose database.

| Check                              | Result                                       |
| ---------------------------------- | -------------------------------------------- |
| Contracts, database and API suites | 34, 48 and 105 passed                        |
| Worker: ruff, mypy, pytest         | Passed                                       |
| End to end in Chromium             | 84 passed, including axe in two themes       |
| Production build                   | Passed                                       |
| Dependency audit                   | No known vulnerabilities after two overrides |

Not done: load tests, screen reader tests, Firefox and Safari, and any independent review. All review
so far was by the author of the code.
