# Session handoff

Updated 2026-12-25.

## Where things stand

Phases 0 and 1 are complete locally, and so is Phase 2 except for the parts listed in the
[roadmap](ROADMAP.md). [STATUS](STATUS.md) has the evidence. Work is on
`feat/accounts-and-workspaces`, stacked on `feat/analysis-vertical-slice` and
`chore/repo-foundation`. There is no remote and no `main` branch yet.

## Next

1. **Owner:** create the GitHub repository, then push and open the pull requests in order. That runs
   CI for the first time.
2. **Owner:** choose a mail provider. Until then, messages are only written to files.
3. Phase 3 without a payment provider: plans, limits per workspace and usage metering. Prices are the
   owner's decision.

## Worth knowing

- Start with `pnpm db:start`, `pnpm db:migrate` and `pnpm dev`. The project's PostgreSQL uses port 5442.
- Emails sent locally are files in `.data/outbox`. Open the newest to find a link.
- After changing `packages/contracts`, run its `generate` script. A test fails if you forget.
- End-to-end tests use the built app, so run `pnpm build` first. They have found faults that the API
  tests cannot, because those call the handlers directly.
- Connection timeouts in tests usually mean the computer is overloaded.
