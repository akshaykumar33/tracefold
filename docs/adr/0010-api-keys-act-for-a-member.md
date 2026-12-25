# ADR 0010: An API key acts for the member who made it

Accepted, 2026-12-25

## Context

Programs need to submit code and read reports without a browser session. A key is copied into build
servers and scripts, so some will leak, and people leave workspaces without tidying up.

## Options

1. **Keys that belong to the workspace.** They survive people leaving, but someone who has left may
   still hold a working key, and nobody owns it.
2. **Better Auth's API key plugin.** It ties keys to people, outside our row-level security and audit
   log. Workspaces and roles are ours, as [ADR 0008](0008-accounts-in-our-database.md) decided.
3. **Keys that belong to a membership,** in our own table.

## Decision

Option 3. A foreign key to the membership deletes the key when the member leaves. On every request the
database returns the member's current role, and the key may do what both its own access level and that
role allow. No key can manage members, settings or other keys.

The key is found through a database function that takes its hash, because the key is what tells us the
workspace. The web role cannot change a stored key, so none can be extended or moved.

A request with a bad key is refused, even with a valid cookie. Falling back would hide the mistake and
act in a workspace the caller did not mean.

## Consequences

- Removing or demoting someone also limits their programs, with nothing else to remember.
- A team's automation stops when the person who set it up leaves. Service accounts could solve this
  later, if customers ask.
- Every request with a key costs one more query, and a write at most every five minutes.
