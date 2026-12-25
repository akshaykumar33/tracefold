# ADR 0002: PostgreSQL is the queue

Accepted, 2026-12-25

## Context

A submission must create stored source and a job together. With an external queue, a crash between
the two leaves source nobody processes, or a job with no source.

## Options

1. **SQS or Redis.** Higher throughput, but needs an outbox and another service everywhere.
2. **A PostgreSQL table with `FOR UPDATE SKIP LOCKED`.**

## Decision

Option 2. Each claim gets a lease token, and a result is stored only if its token still matches.
Triggers enforce the state machine.

## Consequences

Tests can check the whole flow with one dependency. The queue shares the database's capacity.
Reconsider when claiming jobs shows up in database load, or when jobs run for minutes.
