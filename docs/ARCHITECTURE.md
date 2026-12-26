# Architecture

Everything on this page is implemented unless it is marked **planned**.

## Containers

```mermaid
flowchart LR
  browser[Browser] -->|HTTPS, JSON| web[Next.js<br/>pages and API]
  web -->|tracefold_app role| db[(PostgreSQL)]
  web -->|SMTP| mail[Mail server]
  worker[Python worker] -->|tracefold_worker role| db
  worker -->|pipe, no credentials| child[Isolated parser process]
  worker -.->|assisted mode only| model[OpenAI or Anthropic]
```

| Part                 | Responsibility                                                                 |
| -------------------- | ------------------------------------------------------------------------------ |
| `apps/web`           | Pages, HTTP API, accounts, roles, rate limits, email, encryption of new source |
| `services/analysis`  | Queue worker, parsers, metrics, refactoring and its verifier                   |
| `packages/contracts` | Shapes shared by every part, and the JSON Schema and OpenAPI outputs           |
| `packages/database`  | Schema, migrations, row-level security, tenant-scoped access                   |

It is a modular monolith plus one worker. The worker is separate because Python has the best tools
for analysing Python, and because parsing hostile input should not share a process with sessions.

## Analysing code

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Web
  participant D as PostgreSQL
  participant P as Worker
  B->>W: POST /api/v1/analyses
  W->>D: one transaction: encrypted source, job, analysis
  W-->>B: 202 with the analysis, QUEUED
  P->>D: claim job (SKIP LOCKED), set lease
  P->>P: decrypt, analyse in the child process
  P->>D: store report, job SUCCEEDED
  loop until finished
    B->>W: GET /api/v1/analyses/{id}
  end
```

The source and the job are written in the same transaction. Either both exist or neither does, so no
outbox is needed.

## Refactoring

```mermaid
flowchart LR
  source --> propose[LibCST transformer<br/>lists every edit]
  source -.->|assisted mode| model[Language model suggests<br/>names, descriptions] -.-> propose
  propose --> verify[Independent ast verifier]
  verify -->|normal forms match,<br/>comments kept| proposed
  verify -->|anything else differs| withheld
  proposed --> decision{User decides}
```

The proposer and the verifier share no transformation code. They do share the check that finds unused
imports. If the version with suggestions fails, the rules are tried without them. See
[AI_PIPELINE](AI_PIPELINE.md).

## Job states

```mermaid
stateDiagram-v2
  [*] --> QUEUED
  QUEUED --> RUNNING: claimed
  RUNNING --> QUEUED: lease expired, attempts left
  RUNNING --> SUCCEEDED
  RUNNING --> FAILED
  QUEUED --> CANCELLED
  RUNNING --> CANCELLED
  QUEUED --> EXPIRED: deadline passed
  RUNNING --> EXPIRED: deadline passed
```

A database trigger rejects any other change.

## When something fails

| Failure                         | What happens                                                        |
| ------------------------------- | ------------------------------------------------------------------- |
| Worker dies mid-job             | Its lease expires and the job is retried, at most three attempts    |
| A slow worker finishes too late | Its lease token no longer matches, so its result is discarded       |
| Parser hangs                    | The child is killed and replaced, and the job fails without a retry |
| Parser crashes                  | The child is replaced and the job retried, at most three attempts   |
| Database is unavailable         | API answers 503; the worker reconnects                              |
| Mail server is unavailable      | The message is lost and logged. The person can ask for it again     |
| Worker is stopped               | Submissions wait, then expire                                       |
| Reply to a submission is lost   | The client retries with the same idempotency key and gets the first |
| User erases during a job        | The job is cancelled first, so it cannot store a copy afterwards    |

## Planned

Billing, a detection model, repository integrations and an admin
application. None of them has code. Order and blockers are in [ROADMAP](ROADMAP.md).
