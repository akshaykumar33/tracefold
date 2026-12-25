---
name: analysis-rule
description: Add a metric or finding to the static analysis.
---

# Add a metric or finding to the static analysis

## Steps

1. Define the rule precisely, including its limit and what must not match.
2. Add its title and advice to `packages/contracts/src/rules.ts`, then generate.
3. Implement it in `services/analysis/src/tracefold_analysis/languages`, without recursion on input depth.
4. Return line numbers and numbers only.

## Required checks

- Tests for a match, a near miss, the exact limit and malformed input.
- The property tests still pass: any text gives a valid report with no source in it.

## Stop if

- The wording suggests that a style shows who wrote the code.
- The rule needs types or other files, which the analysis does not have.

## Deliverables

Rule, wording, tests and regenerated schemas.

## References

[AI_PIPELINE](../../../docs/AI_PIPELINE.md), [ADR 0004](../../../docs/adr/0004-reports-without-source.md)
