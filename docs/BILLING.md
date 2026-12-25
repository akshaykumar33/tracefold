# Plans, usage and billing

No payment provider is connected and nothing can be bought. Plans, limits and seats work, and the
owner sets a paid plan by hand. Prices, trial length and trial limits are proposals to confirm.

## Plans

They are defined once, in `packages/contracts/src/plans.ts`. The pricing page, the limits and the
command below all read that file, so this page does not repeat the numbers.

- **No account, Free, Trial:** apply when there is no subscription. An organization starts with a
  trial. When it ends, reports stay readable and new work is refused.
- **Pro, Team, Business:** need a row in `subscriptions`. Allowances multiply by seats and are shared.

To change a plan's terms, add an entry with the next version. Never edit one that is in use:
subscriptions keep the version they started with until they change plan.

## Setting a plan

```sh
pnpm plan:set --workspace <id> --plan team --seats 5 --ends 2027-03-31
pnpm plan:set --workspace <id> --plan none
```

The workspace id is on its settings page. Without `--ends`, the plan lasts until it is changed. The
command uses the database owner role, and the change appears in the workspace's activity. Lowering
the seats removes nobody, but nobody can join until enough people have left.

## How work is counted

1. Submitting code or asking for a refactoring adds one, in the transaction that creates the job. One
   statement checks the limit and counts, so simultaneous requests cannot both take the last one.
2. Repeating a request with the same `Idempotency-Key` counts once.
3. If the job fails, is cancelled or expires, a database trigger gives the unit back, once.

Periods are calendar days for visitors and calendar months for everyone else, in UTC.

Seats are members plus pending invitations. Inviting, accepting and changing a plan lock the
workspace first, so two people cannot take the last seat.

## What payments will need

A provider account, then: checkout, a signed webhook that is safe to receive twice, invoices with
tax, failed payment handling, and refunds. The webhook would write `subscriptions` the way
`setPlan` does now. [ADR 0009](adr/0009-usage-counted-with-the-job.md) explains the design.
