---
name: refactoring-rule
description: Add a verified Python transformation.
---

# Add a verified Python transformation

## Steps

1. Write down when the rewrite is equivalent, thinking about side effects, truthiness, `__eq__`, scope and comments.
2. If it depends on how the code is used, mark it `needs_review` and offer it only in `idiomatic`.
3. Implement it in `transform.py` with LibCST and record each edit.
4. Separately, without copying, teach `verify.py` the matching normal form with `ast`.
5. Add wording to `packages/contracts/src/rules.ts`, then generate.

## Required checks

- Before and after pairs, and code that looks similar but must not change.
- Deliberately break the transformer. The verifier must reject the result.
- Extend the generated programs in `test_refactoring.py` so they contain the pattern.
- Run it over standard library modules and look for rejections.

## Stop if

- The verifier was loosened until the test passed, without an argument for equivalence.
- A comment disappears or moves to another statement.

## Deliverables

Transformation, verifier rule, tests and wording.

## References

[AI_PIPELINE](../../../docs/AI_PIPELINE.md), [ADR 0006](../../../docs/adr/0006-independent-verifier.md)
