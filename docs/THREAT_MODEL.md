# Threat model

**Assets:** submitted source, session tokens, the encryption key, and the credibility of reports.

**Likely attackers:** scanners, a visitor looking for other people's code, someone submitting input
built to break a parser, and another website acting through a visitor's browser.

| Threat                           | Control                                                      | Tested by                               |
| -------------------------------- | ------------------------------------------------------------ | --------------------------------------- |
| Reading another workspace's code | Row-level security, `404` for anything outside the workspace | `isolation.test.ts`, `api.test.ts`, e2e |
| Stolen database copy             | AES-256-GCM, key held outside the database                   | `crypto.test.ts`, `test_worker.py`      |
| Moving ciphertext between rows   | Workspace and artifact ids are authenticated                 | `crypto.test.ts`, `test_worker.py`      |
| Submitted code executing         | It is only parsed                                            | By design; there is no code path        |
| Parser hang or crash             | Child process, 20 s deadline, no credentials                 | `test_isolation.py`                     |
| Source leaking through logs      | Logs hold ids, codes and stack frames, never messages        | `api.test.ts`, `test_worker.py`         |
| Source left after erasure        | Erasure cancels jobs and clears copies under a lock          | `api.test.ts`, `test_worker.py`         |
| Cross-site request forgery       | Origin check, `SameSite=Lax`                                 | `api.test.ts`                           |
| Script injection                 | React escaping, nonce-based CSP                              | e2e                                     |
| Flooding                         | Hourly limit per address, body limit, short timeouts         | `api.test.ts`                           |
| Misleading authorship claims     | No score without a validated model                           | `test_analysis.py`                      |

## Remaining risks

- The child process limits memory on Linux only, and is not a sandbox. Production needs a container
  with no network, a read-only file system and a memory limit.
- One key encrypts everything and there is no rotation procedure.
- IPv6 clients can change address within their network to avoid the rate limit.
- Expired source is unreadable at once, but its ciphertext is cleared only while a worker runs.
- No independent security review has been done.
