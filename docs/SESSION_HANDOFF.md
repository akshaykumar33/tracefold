# Session handoff

Updated 2026-12-25.

## Where things stand

Phases 0 and 1 are complete locally. [STATUS](STATUS.md) has the evidence. Work is on
`feat/analysis-vertical-slice`, stacked on `chore/repo-foundation`. There is no remote and no `main`
branch yet.

## Next

1. **Owner:** create the GitHub repository, then push and open the first pull request. That runs CI
   for the first time.
2. Start Phase 2: accounts, workspaces, roles, invitations and the audit log. Password sign-in needs
   no outside service. Delivering email does.

## Worth knowing

- Start with `pnpm db:start` and `pnpm dev`. The project's PostgreSQL uses port 5442.
- After changing `packages/contracts`, run its `generate` script. A test fails if you forget.
- End-to-end tests use the built app, so run `pnpm build` first.
- Connection timeouts in tests usually mean the computer is overloaded.
