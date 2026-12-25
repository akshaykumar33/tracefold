# ADR 0009: Usage is counted in the transaction that creates the job

Accepted, 2026-12-25

## Context

Plans limit analyses, refactorings and seats. Two requests can arrive at the same moment for the last
unit, a client can retry, and a job can fail after it was counted. No payment provider has been
chosen, so the design cannot depend on one.

## Options

1. **Count finished jobs when a request arrives.** Nothing extra to store, but simultaneous requests
   all see the same count and pass together.
2. **Let a payment provider meter usage.** It would tie every submission to an outside service.
3. **Keep a counter per workspace, kind of work and period,** changed with the job.

## Decision

Option 3. An upsert that only succeeds below the limit both checks and counts. It shares the
transaction with the job and the idempotency key, so none of them exists without the others. A
trigger returns the unit when a job ends without a result, because the worker finishes most jobs and
has no access to usage.

Plans are versioned entries in code, not rows. `resolveEntitlements` is the only function that
turns a workspace and its subscription into limits. The web server can read subscriptions and cannot
write them.

## Consequences

- Submissions from one workspace wait for each other for the length of a short transaction.
- A provider's webhook can be added later without changing how work is counted.
- Changing a price or limit needs a release. In return it is reviewed and tested like other code.
- Work submitted just before midnight UTC counts in the period it was submitted in.
