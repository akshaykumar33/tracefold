# ADR 0003: Source is stored encrypted in PostgreSQL, with expiry

Accepted, 2026-12-25

## Context

Source must outlive the request but not for long, and "erased" has to mean erased. Submissions are at
most 100 kB.

## Options

1. **Object storage.** Suits large files, but erasure and job creation stop being atomic.
2. **A PostgreSQL column, encrypted by the application.**

## Decision

Option 2, using AES-256-GCM. The workspace and artifact ids are authenticated with the ciphertext, so
a value copied to another row does not decrypt. Erasing clears the ciphertext and leaves a tombstone.
A database trigger allows no other change.

## Consequences

Someone with a database copy but not the key cannot read source. Backups will hold ciphertext until
they age out, so backup retention must be decided before launch. Repository-sized input will need
object storage. Key rotation is possible because rows store a key id, but no procedure exists yet.
