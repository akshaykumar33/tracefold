# Dependencies

Versions are pinned in `package.json`, `pyproject.toml` and the lockfiles.

## Web

| Package                               | Why it is needed                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `next`, `react`, `react-dom`          | Pages and API in one application                                                                 |
| `zod`                                 | One definition for validation, types and generated schemas                                       |
| `drizzle-orm`, `drizzle-kit`, `pg`    | Typed queries and reviewable SQL migrations                                                      |
| `better-auth`                         | Passwords, sessions and two-factor sign-in. See [ADR 0008](adr/0008-accounts-in-our-database.md) |
| `nodemailer`                          | Sending email over SMTP                                                                          |
| `uqr`                                 | QR code for setting up two-factor sign-in, drawn in the browser                                  |
| `@tanstack/react-query`               | Polling, retries and shared state for server data                                                |
| `monaco-editor`                       | Code editing and side-by-side diffs                                                              |
| `diff`                                | The unified diff behind "Download patch"                                                         |
| `@base-ui/react`                      | Unstyled select and menu with the keyboard, typing ahead and focus handled                       |
| `@phosphor-icons/react`               | Icons, imported one file at a time                                                               |
| `three`                               | The folding sheets on the landing page, loaded after the page                                    |
| `motion`                              | Springs that can be interrupted, layout changes and exits, all of which respect reduced motion   |
| `tailwindcss`, `@tailwindcss/postcss` | Styling from tokens                                                                              |
| `@fontsource-variable/*`              | Self-hosted fonts, with no request to a third party                                              |
| `server-only`                         | Fails the build if server code reaches the browser                                               |

## Worker

| Package                    | Why it is needed                                           |
| -------------------------- | ---------------------------------------------------------- |
| `libcst`                   | Edits Python while keeping formatting and comments         |
| `tree-sitter` and grammars | Error-tolerant parsing of JavaScript and TypeScript        |
| `psycopg`                  | PostgreSQL driver                                          |
| `cryptography`             | AES-256-GCM                                                |
| `anthropic`                | Suggestions from Claude in the `assisted` refactoring mode |
| `pydantic-settings`        | Validated configuration                                    |

## Development

Turborepo, TypeScript, ESLint, Prettier, knip, Vitest, Playwright, axe, ruff, mypy, pytest,
Hypothesis and jsonschema. Each runs in the checks listed in [AGENTS.md](../AGENTS.md#done-means).

TypeScript stays on 6.0 until `typescript-eslint` supports 7.
