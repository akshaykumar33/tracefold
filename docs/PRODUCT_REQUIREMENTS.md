# Product requirements

## Problem

Teams, teachers and maintainers are asked how much of some code was written by AI. The tools that
answer usually give one confident percentage that nobody can check, and people are judged by it.

Tracefold answers a narrower question with evidence, and says "unknown" when that is the answer.

## Users

| User               | Needs to                                                      |
| ------------------ | ------------------------------------------------------------- |
| Individual author  | Declare AI use, see structural problems, simplify code safely |
| Reviewer or lead   | See what was declared without guessing about the rest         |
| Organization admin | Control who sees what                                         |

## Requirements for the current phase

1. Paste or open a file of up to 100 kB in a supported language.
2. Get a report with metrics, findings and line numbers.
3. State which lines AI helped with, or decline to say.
4. See declared, recorded, estimated and unknown authorship separately.
5. For Python, get a refactoring as a diff, with each edit and each check listed.
6. Accept or reject it, then copy or download the result.
7. Erase the source at any time and keep the report.
8. Do all of this by keyboard, on a phone, and in either theme.
9. Start without an account, and keep that work when signing up.
10. Find earlier reports.
11. Share a workspace with a team, where each role sees and does only what it should.

## Not goals

- Proving who wrote something, or calling code "human".
- Making AI-written code look human in order to evade detection.
- Running submitted code.

## Measures

Usage is not measured, because there is no deployment. Before launch we need targets for completed
analyses, accepted refactorings and time to report.
