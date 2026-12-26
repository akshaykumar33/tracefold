# Session handoff

Updated 2026-12-26.

## Where things stand

Everything is on `main` at [akshaykumar33/tracefold](https://github.com/akshaykumar33/tracefold), and CI
passes. [STATUS](STATUS.md) has the evidence, and the [roadmap](ROADMAP.md) has what is left.

- Phases 0 and 1 are complete. Phase 2 lacks OAuth sign-in.
- Phase 3 has plans, usage and seat limits, the pricing page and the owner's `pnpm plan:set` command.
  Payments wait for a provider. See [BILLING](BILLING.md).
- API keys and custom roles are described in [ACCESS](ACCESS.md#api-keys), and the interface in
  [DESIGN_SYSTEM](DESIGN_SYSTEM.md).

## Next

1. **Owner:** confirm prices, trial length and trial limits, and choose a payment provider.
2. **Owner:** choose a mail provider. Until then, messages are only written to files.
3. **Owner:** set an Anthropic API key and approve one paid call. The `assisted` mode has only been
   tested against a stand-in. See [ENVIRONMENT](ENVIRONMENT.md#ai-assistance).
4. **Owner:** create Google and GitHub sign-in credentials, and choose a license.
5. Work that needs none of these: a load test, then the parts of Phase 5 that do not run customer code.

## Worth knowing

- Start with `pnpm db:start`, `pnpm db:migrate` and `pnpm dev`. The project's PostgreSQL uses port 5442.
- Emails sent locally are files in `.data/outbox`. Open the newest to find a link.
- After changing `packages/contracts`, run its `generate` script. A test fails if you forget.
- End-to-end tests use the built app, so run `pnpm build` first. They have found faults that the API
  tests cannot, because those call the handlers directly.
- Connection timeouts in tests usually mean the computer is overloaded.
