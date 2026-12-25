# Data retention

| Data                                 | Kept for                                              |
| ------------------------------------ | ----------------------------------------------------- |
| Submitted source and refactored code | `SOURCE_TTL_MINUTES`, 60 by default, or until erased  |
| Reports and decisions                | Until the anonymous workspace expires, after 24 hours |
| Session token hash                   | 24 hours                                              |
| Idempotency keys                     | Until they expire                                     |
| Hashed client address                | About one day                                         |
| Logs                                 | Not decided. They contain no source or addresses      |

Source is unreadable from the moment it expires. A worker clears the ciphertext within about 30
seconds and leaves a tombstone, so the report can say what happened.

Submissions are not used for training. Doing so would need separate, explicit consent.

**Undecided before launch:** backup retention. An erased row stays in older backups, encrypted, until
they are deleted.
