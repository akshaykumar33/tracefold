# ADR 0004: Reports never contain source text

Accepted, 2026-12-25

## Context

Reports outlive the source. If a report quoted code or function names, erasing the source would not
erase it.

## Decision

Reports hold rule ids, line numbers, counts and measurements. The interface joins them with the
source while it exists, and takes explanations from the rule catalogue.

## Consequences

Erasure is complete and simple to explain. After it, functions can only be identified by line number.
Tests scan reports for identifiers from the input.
