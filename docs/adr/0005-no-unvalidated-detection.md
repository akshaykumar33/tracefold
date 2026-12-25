# ADR 0005: No detection result without a validated model

Accepted, 2026-12-25

## Context

People expect an "AI percentage". No labelled, licensed data set or evaluated model exists here, and
a wrong accusation does real harm.

## Options

1. **Heuristics from style.** Quick, and unfounded: tidy code is not evidence of a machine.
2. **Ask a language model.** Its answer is not calibrated or reproducible.
3. **Report that detection is unavailable until a model passes defined gates.**

## Decision

Option 3. The contract already has `model_unavailable`, `insufficient_evidence` and `scored`, so
adding a model does not change its shape. [The gates](../MODEL_EVALUATION.md) are set before training.

## Consequences

The feature people ask for first is missing, and the interface says so plainly.
