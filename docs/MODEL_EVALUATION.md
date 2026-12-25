# Model evaluation

**Status: proposed. There is no data set, model or result.** This page fixes the rules first, so they
cannot be adjusted to fit a model.

## Why accuracy is not enough

If 5% of submissions are AI-written, a detector that catches 90% of them and wrongly flags 5% of the
rest is wrong about half of the people it flags. The false positive rate decides whether this is
usable, and it must be known for each language and kind of code.

## Data

- Licence and consent recorded for every sample, with provenance of the label.
- Human samples that predate common AI assistants, plus recent samples with a verified origin.
- AI samples from several model families, including edited and mixed code.
- Splits by repository, author and time, never by file. Near-duplicates removed across splits.
- Customer submissions are never used.

## Gates

A model is enabled for one language at a time, on held-out data, with 95% confidence intervals.

| Measure                    | Gate                                                |
| -------------------------- | --------------------------------------------------- |
| False positive rate        | Upper bound at most 1%, and at most 2% in any slice |
| Expected calibration error | At most 0.05                                        |
| Coverage after abstaining  | Reported, with no minimum                           |
| Unseen model family        | Reported; the false positive gate still applies     |
| Slices                     | Length, domain, novice code, generated boilerplate  |

These numbers are proposals for the owner to confirm before any training.

## Release

1. Publish the evaluation and its limits on the methodology page.
2. Set a minimum length below which the answer is `insufficient_evidence`.
3. Run without showing results, and compare the score distribution with the evaluation.
4. Enable it, keep the version in each report, and keep the switch back to `model_unavailable`.
