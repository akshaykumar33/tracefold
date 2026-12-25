---
name: background-job
description: Change the queue or add a kind of job.
---

# Change the queue or add a kind of job

## Steps

1. Insert the job in the same transaction as the data it needs.
2. Do the work in the isolated child process if it touches submitted code.
3. Store the result and finish the job in one transaction that checks the lease token.
4. Decide which failures can be retried. A timeout cannot; a crash can.

## Required checks

- Tests for two workers, a lost lease, an erased source, a crash and a timeout.
- The job is safe to run twice.

## Stop if

- A transaction stays open while code is parsed.
- One bad job stops the worker.

## Deliverables

Worker change, tests and an updated failure table.

## References

[ARCHITECTURE](../../../docs/ARCHITECTURE.md), [ADR 0002](../../../docs/adr/0002-postgres-queue.md)
