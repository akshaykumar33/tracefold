# Testing

| Command             | Runs                                                                               |
| ------------------- | ---------------------------------------------------------------------------------- |
| `pnpm test`         | Contracts, database and API suites                                                 |
| `pnpm worker:check` | ruff, mypy and pytest for the worker, in parallel                                  |
| `pnpm test:e2e`     | The built app, the real worker and PostgreSQL in a browser. Run `pnpm build` first |

The database must be running. Install the browser once with
`pnpm --filter @tracefold/web exec playwright install chromium`.

Do not run `pnpm test` and `pnpm test:e2e` together: both use the `tracefold_test` database, and the
end-to-end worker would take jobs that the API tests queue.

## Where a test goes

| You changed                       | Test it in                                                 |
| --------------------------------- | ---------------------------------------------------------- |
| A shared shape                    | `packages/contracts/src/contracts.test.ts`                 |
| A table, policy or trigger        | `packages/database/test/isolation.test.ts`                 |
| An endpoint for analysis          | `apps/web/src/server/api.test.ts`, on a real database      |
| Accounts, roles or invitations    | `apps/web/src/server/accounts.test.ts`, on a real database |
| Usage or seat limits              | `apps/web/src/server/usage.test.ts`, on a real database    |
| Setting a plan                    | `packages/database/test/plans.test.ts`                     |
| A metric or finding               | `services/analysis/tests/test_analysis.py`                 |
| A transformation                  | `services/analysis/tests/test_refactoring.py`              |
| Queue behaviour                   | `services/analysis/tests/test_worker.py`                   |
| Custom roles                      | `apps/web/src/server/roles.test.ts`, on a real database    |
| API keys                          | `apps/web/src/server/api-keys.test.ts`, on a real database |
| Something only a browser can show | `apps/web/e2e`                                             |

Property tests use Hypothesis to generate programs, run both versions and compare them.

After changing the report's appearance, run `pnpm --filter @tracefold/web screenshots` to retake the
landing page images.

## Not covered

Load, screen readers, Firefox and Safari have not been tested. axe finds only some accessibility
problems.
