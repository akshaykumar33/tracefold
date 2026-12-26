<p align="center">
  <img src="apps/web/src/app/icon.svg" width="72" height="72" alt="">
</p>

<h1 align="center">Tracefold</h1>

<p align="center"><strong>Evidence about code, without guesses.</strong></p>

<p align="center">
  <a href="https://github.com/akshaykumar33/tracefold/actions/workflows/ci.yml"><img src="https://github.com/akshaykumar33/tracefold/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/screenshots/report-dark.png">
  <img src="apps/web/public/screenshots/report-light.png" alt="A Tracefold report: 12 of 28 lines declared as AI-assisted, 16 unknown, no model score, and findings listed beside the code.">
</picture>

Tracefold reports on source code for people who need to know what is in it: how it is structured,
which parts its author says AI helped with, and how it could be simplified safely.

- **Structure.** Complexity, nesting, repetition, naming and 17 rules with line numbers.
- **Authorship evidence.** Declared, recorded, estimated and unknown are reported separately and
  never merged into one percentage.
- **Verified refactoring.** Python only. An independent checker must confirm each proposal or it is
  withheld.
- **Teams.** Organizations with invitations, roles and an activity log. An account is optional.

Press Ctrl+K, or ⌘K on a Mac, to open a page, a recent report or a single setting.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/screenshots/palette-dark.png">
  <img src="apps/web/public/screenshots/palette-light.png" alt="The command palette over the reports page, listing pages, the latest report with its findings, and settings.">
</picture>

It does **not** detect AI-written code. No detection model has been trained or validated, so reports
say the likelihood is unavailable. [Model evaluation](docs/MODEL_EVALUATION.md) sets the conditions a
model must meet first.

This is a local preview. Nothing has been deployed. See [STATUS](docs/STATUS.md) for what works.

## How it is built

| Part            | Made with                                                          |
| --------------- | ------------------------------------------------------------------ |
| Web app and API | Next.js, React, TypeScript, Tailwind CSS, Motion, Monaco           |
| Analysis worker | Python, LibCST, tree-sitter. It parses code and never runs it      |
| Database        | PostgreSQL with row-level security between workspaces, and Drizzle |
| Contracts       | Zod schemas that generate the types and the OpenAPI document       |

## Quick start

You need Node 24, pnpm 10, [uv](https://docs.astral.sh/uv/), and either PostgreSQL 17+ binaries or
Docker.

```sh
pnpm install
pnpm run setup      # writes .env with new local secrets
pnpm db:start       # or: pnpm db:up, to use Docker
pnpm db:migrate
pnpm dev            # web server and worker, on http://localhost:3100
```

Open <http://localhost:3100/analyze> and choose **Load an example**. Problems are covered in
[Local setup](docs/LOCAL_SETUP.md).

## Documentation

| Read this                            | To learn                                  |
| ------------------------------------ | ----------------------------------------- |
| [Architecture](docs/ARCHITECTURE.md) | How the parts fit and how a request flows |
| [Status](docs/STATUS.md)             | What works, and what was tested           |
| [Roadmap](docs/ROADMAP.md)           | What comes next                           |
| [Decisions](docs/DECISIONS.md)       | Why it is built this way                  |
| [All documents](docs/README.md)      | Everything else                           |
| [Contributing](CONTRIBUTING.md)      | How to make a change                      |
| [Engineering policy](AGENTS.md)      | Rules for people and coding agents        |
