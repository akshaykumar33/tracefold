# Data retention

| Data                                      | Kept for                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| Submitted source and refactored code      | `SOURCE_TTL_MINUTES`, 60 by default, or until erased                                     |
| Reports and decisions, without an account | Until the workspace expires, after 24 hours                                              |
| Reports and decisions, with an account    | Until the workspace is deleted                                                           |
| Name, email address, password hash        | Until the account is deleted                                                             |
| Sessions, with the browser's name         | 24 hours without an account, 7 days after last use with one                              |
| Confirmation and reset links              | One hour                                                                                 |
| Unanswered invitations                    | 7 days                                                                                   |
| API keys, as a hash                       | Until revoked, or until the member leaves. Expired keys stay listed                      |
| Audit log                                 | Until the workspace is deleted. A deleted account no longer appears by name as the actor |
| Idempotency keys                          | Until they expire                                                                        |
| Hashed client address                     | About one day                                                                            |
| Logs                                      | Not decided. They contain no source or addresses                                         |

Source is unreadable from the moment it expires. A worker clears the ciphertext within about 30
seconds and leaves a tombstone, so the report can say what happened.

Deleting an account removes the personal workspace and every membership at once. Work done in an
organization stays with it.

**Leaving the system.** In the `assisted` refactoring mode, which the operator turns on and a person
chooses each time, the source is sent to the provider that the interface names. Erasing it here does not
erase it there.

- **OpenAI** keeps requests for up to 30 days to monitor abuse. We ask it not to store them for any other
  purpose, and it does not train on them unless the account owner opts in.
- **Anthropic** has to keep requests for 30 days for the default model, Claude Opus 5.6. If a safety filter
  declines a request, another Claude model answers it.

Both offer zero retention by agreement. With Anthropic, that also needs
`AI_ASSIST_MODEL=claude-opus-5-5`.

We do not use submissions for training. Doing so would need separate, explicit consent.

**Undecided before launch:** backup retention. An erased row stays in older backups, encrypted, until
they are deleted.
