---
name: documentation
description: Keep the documents true after a change.
---

# Keep the documents true after a change

## Steps

1. Find every document that mentions what changed: `rg -l <name> docs *.md .agents`.
2. Update the behaviour, then STATUS.md with how far it was verified.
3. Run each command that you wrote.
4. Delete text that no longer helps.

## Required checks

- `pnpm check:docs` and `pnpm format:check` pass.
- Planned work is labelled as planned.

## Stop if

- A status says "tested" without a test that was run.
- The same fact is explained in two places.

## Deliverables

Updated documents and a changelog entry if users will notice.

## References

[Document index](../../../docs/README.md)
