---
name: security-review
description: Review a change for security before it is merged.
---

# Review a change for security before it is merged

## Steps

1. List what data the change touches and which trust boundary it crosses.
2. For each endpoint: who may call it, what happens with another workspace's id, and what happens if it is called twice at once.
3. Follow submitted code through the change. It must not reach a log, error, report, metric or URL.
4. Check new dependencies: maintenance, install scripts and the lockfile diff.
5. Try to break it with a real request, not only by reading.

## Required checks

- Each finding has a scenario, a severity and a location.
- Each fix has a test that fails without it.

## Stop if

- The reviewer wrote the change and calls the review independent.
- A finding is closed because it is unlikely, without saying why.

## Deliverables

Findings, fixes with tests and an updated threat model.

## References

[THREAT_MODEL](../../../docs/THREAT_MODEL.md), [ACCESS](../../../docs/ACCESS.md)
