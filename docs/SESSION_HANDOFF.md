# Session handoff

Updated 2026-12-25.

## Where things stand

Phases 0 and 1 are complete locally, and so is Phase 2 except for the parts listed in the
[roadmap](ROADMAP.md). [STATUS](STATUS.md) has the evidence. Work is on
`feat/accounts-and-workspaces`, stacked on `feat/analysis-vertical-slice` and
`chore/repo-foundation`. The repository is public at
[akshaykumar33/tracefold](https://github.com/akshaykumar33/tracefold). `main` starts at
`chore/repo-foundation`, and each later branch has a pull request.

Phase 3 is on `feat/plans-and-usage`, stacked on those. Plans, usage and seat limits, the pricing page
and the owner's `pnpm plan:set` command work. Payments wait for a provider. See [BILLING](BILLING.md).

API keys and the guide at `/docs/api` are on `feat/api-keys`, stacked on that. See
[ACCESS](ACCESS.md#api-keys). Custom roles are on `feat/custom-roles`, and
the command palette on `feat/command-palette`, each stacked on the one before. The visual redesign is on
`feat/interface-redesign`, stacked on those. See [DESIGN_SYSTEM](DESIGN_SYSTEM.md).

## Next

1. **Owner:** review and merge the pull requests in order, oldest first. Each one contains the ones
   before it until those are merged.
2. **Owner:** confirm prices, trial length and trial limits, and choose a payment provider.
3. **Owner:** choose a mail provider. Until then, messages are only written to files.
4. Work that needs none of these: a load test, then the parts of Phase 5 that do not run customer code.

## Worth knowing

- Start with `pnpm db:start`, `pnpm db:migrate` and `pnpm dev`. The project's PostgreSQL uses port 5442.
- Emails sent locally are files in `.data/outbox`. Open the newest to find a link.
- After changing `packages/contracts`, run its `generate` script. A test fails if you forget.
- End-to-end tests use the built app, so run `pnpm build` first. They have found faults that the API
  tests cannot, because those call the handlers directly.
- Connection timeouts in tests usually mean the computer is overloaded.
