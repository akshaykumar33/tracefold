# ADR 0006: A second implementation verifies refactorings

Accepted, 2026-12-25

## Context

A bug in a transformation produces plausible, wrong code. Running the user's tests would be the best
check, but we do not execute submissions.

## Options

1. **Trust the transformer's own tests.** The same misunderstanding ends up in both.
2. **Execute in a sandbox.** Stronger evidence, and a large security surface.
3. **Reduce both versions to a normal form with separate code and compare.**

## Decision

Option 3. LibCST proposes. A verifier built on `ast` normalises only the differences the listed edits
allow, and compares. Any other difference withholds the proposal. Types, tests and differential
execution are reported as `not_run`.

## Consequences

Every new transformation must be written twice, on purpose. The verifier argues from structure: code
that inspects its own source or bytecode can still behave differently. Both sides use the same helper
to find unused imports, so a bug there would not be caught; that edit is marked `needs_review`.
