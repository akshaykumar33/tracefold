# ADR 0011: A language model suggests words, not code

Accepted, 2026-12-26

## Context

The rules cannot give a variable a better name or describe a function. A language model can, but it can
also change what the code does, invent facts, or follow instructions hidden in the code it reads. We
[never show a refactoring we have not verified](0006-independent-verifier.md), and we do not run
submissions. Until now, source never left the system.

## Options

1. **Let the model rewrite the file, then verify it.** The verifier accepts only differences it can
   prove harmless, so it would refuse almost every free rewrite. Loosening it would defeat its purpose.
2. **Let the model rewrite the file, and label it unverified.** Easy, and exactly what we promise not
   to do.
3. **Ask the model for names and one-line descriptions only.** Our own code applies them, and the
   verifier confirms the result.

## Decision

Option 3, as a third mode called `assisted`.

- The model returns data in a fixed shape: a function's line, new names for its local variables, and a
  docstring if it has none. Anything else is ignored.
- `suggest.py` applies a name only if the variable is certain to be private to the function. It takes
  scope from CPython's `symtable`. `verify.py` decides the same question separately, from the syntax
  tree.
- A name is an equivalent edit. A docstring is marked `needs_review`, because we cannot check that a
  sentence is true.
- If the model cannot be reached, declines, or suggests something that fails the checks, the rules are
  used alone, and the result says so.
- The mode is off until the operator turns it on. A person chooses it for each refactoring, next to a
  sentence naming the company that receives the code.
- The worker makes the request. The isolated process still has no credentials, and the web server never
  has the API key.

The operator picks the provider, OpenAI or Anthropic. Each is one function that takes the text and returns
suggestions, using the company's own client, so nothing else depends on the choice.

## Consequences

Instructions hidden in submitted code can at worst produce a poor name or an untrue sentence.

The model's larger ideas, such as splitting a function, are out of reach until we can run tests in a
sandbox.

A refactoring can take 30 seconds longer. A failed request is not repeated, because the job's lease
would run out. If a worker dies during a job, the next one asks again, which is billed twice.
