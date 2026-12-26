# Threat model

**Assets:** submitted source, accounts, session tokens, the encryption key, and the credibility of reports.

**Likely attackers:** scanners, a visitor looking for other people's code, a member reaching for
more than their role allows, someone guessing passwords or submitting input built to break a parser, and another website acting through a visitor's browser.

| Threat                           | Control                                                        | Tested by                               |
| -------------------------------- | -------------------------------------------------------------- | --------------------------------------- |
| Reading another workspace's code | Row-level security, `404` for anything outside the workspace   | `isolation.test.ts`, `api.test.ts`, e2e |
| Stolen database copy             | AES-256-GCM, key held outside the database                     | `crypto.test.ts`, `test_worker.py`      |
| Doing more than a role allows    | Permission check on every request, in the resource's workspace | `accounts.test.ts`, e2e                 |
| Giving oneself a stronger role   | Nobody can hand out more than they have                        | `roles.test.ts`, `contracts.test.ts`    |
| Guessing passwords or codes      | Limits per address and per account, optional second factor     | `accounts.test.ts`                      |
| Learning who has an account      | Same reply either way, and the owner of the address is told    | `accounts.test.ts`                      |
| Stolen reset or invitation link  | Single use, short life, kept out of logs and `Referer`         | `accounts.test.ts`, e2e                 |
| Sign-in link leading elsewhere   | Only paths on this site are followed                           | `next-path.test.ts`                     |
| Stolen API key                   | Limited to work in one workspace, expires, revoked at once     | `api-keys.test.ts`, e2e                 |
| Moving ciphertext between rows   | Workspace and artifact ids are authenticated                   | `crypto.test.ts`, `test_worker.py`      |
| Submitted code executing         | It is only parsed                                              | By design; there is no code path        |
| Parser hang or crash             | Child process, 20 s deadline, no credentials                   | `test_isolation.py`                     |
| Source leaking through logs      | Logs hold ids, codes and stack frames, never messages          | `api.test.ts`, `test_worker.py`         |
| Source left after erasure        | Erasure cancels jobs and clears copies under a lock            | `api.test.ts`, `test_worker.py`         |
| Cross-site request forgery       | Origin check, `SameSite=Lax`                                   | `api.test.ts`                           |
| Script injection                 | React escaping, nonce-based CSP                                | e2e                                     |
| Flooding                         | Hourly limit per address, body limit, short timeouts           | `api.test.ts`                           |
| Getting past a plan's limits     | Counted and checked in one statement; plans are read-only here | `usage.test.ts`, `plans.test.ts`        |
| Source sent to a third party     | Off by default, chosen each time, named in the interface       | `api.test.ts`, `test_worker.py`, e2e    |
| Instructions hidden in the code  | The model returns names and sentences, never code; all checked | `test_assistance.py`                    |
| Misleading authorship claims     | No score without a validated model                             | `test_analysis.py`                      |

## Remaining risks

- The child process limits memory on Linux only, and is not a sandbox. Production needs a container
  with no network, a read-only file system and a memory limit.
- Someone who can read the database and `SESSION_SECRET` can take over sessions.
- An owner can delete a workspace and its audit log with it.
- One key encrypts everything and there is no rotation procedure.
- IPv6 clients can change address within their network to avoid the rate limit.
- Expired source is unreadable at once, but its ciphertext is cleared only while a worker runs.
- A visitor who clears cookies gets a new daily allowance, and anyone with an account can start
  another organization with its own trial. The hourly limit per address is the only brake.
- A stolen API key works until someone revokes it or it expires. The workspace sees when a key was last
  used, but not from where.
- In `assisted` mode, a docstring may be untrue. It is marked as needing review, and nothing more.
- No independent security review has been done.
