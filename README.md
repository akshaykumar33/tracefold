# Tracefold

Tracefold reports on source code for people who need to know what is in it: how it is structured,
which parts its author says AI helped with, and how it could be simplified safely.

- **Structure.** Complexity, nesting, repetition, naming and 17 rules with line numbers.
- **Authorship evidence.** Declared, recorded, estimated and unknown are reported separately and
  never merged into one percentage.
- **Verified refactoring.** Python only. An independent checker must confirm each proposal or it is
  withheld.
- **Teams.** Organizations with invitations, roles and an activity log. An account is optional.

It does **not** detect AI-written code. No detection model has been trained or validated, so reports
say the likelihood is unavailable. [Model evaluation](docs/MODEL_EVALUATION.md) sets the conditions a
model must meet first.

This is a local preview. Nothing has been deployed. See [STATUS](docs/STATUS.md) for what works.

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
