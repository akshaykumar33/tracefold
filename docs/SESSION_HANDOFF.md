# Session handoff

Updated 2026-12-25.

## Where things stand

Phases 0 and 1 are complete locally, and so is Phase 2 except for the parts listed in the
[roadmap](ROADMAP.md). [STATUS](STATUS.md) has the evidence. Work is on
`feat/accounts-and-workspaces`, stacked on `feat/analysis-vertical-slice` and
`chore/repo-foundation`. There is no remote and no `main` branch yet.

Phase 3 has started on `feat/plans-and-usage`: the plan catalogue, usage limits, seat limits and
`GET /api/v1/usage` work and are tested through the API. The browser suite has not been run since,
seat limits have no test of their own, and the interface does not show plans or usage yet.

## Next

1. **Owner:** create the GitHub repository, then push and open the pull requests in order. That runs
   CI for the first time.
2. **Owner:** choose a mail provider. Until then, messages are only written to files.
3. Finish Phase 3: seat tests, usage on the workspace and analyzer pages, a pricing page, and a command
   for the owner to set a plan. Without it, an organization stops accepting work after its 14-day
   trial. Then update API, DATABASE, STATUS and ROADMAP. Prices, trial length and trial limits are
   assumptions for the owner to confirm.

## Worth knowing

- Start with `pnpm db:start`, `pnpm db:migrate` and `pnpm dev`. The project's PostgreSQL uses port 5442.
- Emails sent locally are files in `.data/outbox`. Open the newest to find a link.
- After changing `packages/contracts`, run its `generate` script. A test fails if you forget.
- End-to-end tests use the built app, so run `pnpm build` first. They have found faults that the API
  tests cannot, because those call the handlers directly.
- Connection timeouts in tests usually mean the computer is overloaded.
