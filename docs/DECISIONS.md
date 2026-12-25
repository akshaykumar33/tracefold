# Decisions

| ADR                                              | Decision                                              |
| ------------------------------------------------ | ----------------------------------------------------- |
| [0001](adr/0001-modular-monolith.md)             | One web application and one Python worker             |
| [0002](adr/0002-postgres-queue.md)               | PostgreSQL is the queue                               |
| [0003](adr/0003-encrypted-source-in-postgres.md) | Source is stored encrypted in PostgreSQL, with expiry |
| [0004](adr/0004-reports-without-source.md)       | Reports never contain source text                     |
| [0005](adr/0005-no-unvalidated-detection.md)     | No detection result without a validated model         |
| [0006](adr/0006-independent-verifier.md)         | A second implementation verifies refactorings         |
| [0007](adr/0007-tenancy-from-the-start.md)       | Tenant isolation is enforced by the database          |
| [0008](adr/0008-accounts-in-our-database.md)     | Accounts live in our database, through Better Auth    |
| [0009](adr/0009-usage-counted-with-the-job.md)   | Usage is counted in the job's own transaction         |
| [0010](adr/0010-api-keys-act-for-a-member.md)    | An API key acts for the member who made it            |

Smaller choices:

- **Polling, not server-sent events.** Jobs finish in seconds, and polling needs no open connections.
- **TypeScript 6.0.** `typescript-eslint` does not support 7 yet.
- **Inline styles allowed in the CSP.** Monaco creates style elements. Scripts still need a nonce.
- **A native PostgreSQL runner beside Docker,** for machines where Docker is not available.

Add a record when a choice is expensive to reverse. Copy the shape of an existing one, and never
rewrite an accepted record: supersede it.
