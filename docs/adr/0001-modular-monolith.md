# ADR 0001: One web application and one Python worker

Accepted, 2026-12-25

## Context

The target structure lists separate API, inference, validation and refactoring services. There is one
developer and no traffic. Every network boundary adds partial failure, versioning and deployment work.

## Options

1. **Separate services now.** Matches the target, but pays those costs before there is a reason to.
2. **Everything in TypeScript.** One runtime, but no equivalent of CPython's `ast` or LibCST.
3. **Next.js for pages and API, plus one Python worker.**

## Decision

Option 3. The two parts communicate only through the database and `packages/contracts`.

## Consequences

Two runtimes to install. The API cannot scale separately from the pages. Extract a service when a
part needs its own scaling, release cycle or access rights.
