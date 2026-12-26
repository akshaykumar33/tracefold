# Analysis and refactoring pipeline

No machine learning model is involved, except in the `assisted` refactoring mode.

## Analysis

1. **Decode and lex.** Every line is code, comment or blank. Docstrings count as code.
2. **Parse.** CPython's `ast` for Python 3.13, tree-sitter for JavaScript, JSX, TypeScript and TSX.
   - Invalid Python gives line counts only.
   - Tree-sitter recovers, so only the damaged region is marked as not evaluated.
3. **Measure.** Cyclomatic complexity, nesting, parameters and length per function; tokens, naming
   and repeated blocks per file.
4. **Find.** The rules in `packages/contracts/src/rules.ts`. A report lists at most 500 findings and
   gives the true total.
5. **Attribute.** Declared lines are counted among non-blank lines. The rest is unknown.
6. **Report.** Validated against the JSON Schema, with no source text.

## Refactoring

`minimal` applies rewrites that mean the same thing. `idiomatic` adds `== None` to `is None` and
removing unused imports, which depend on how the code is used and are marked `needs_review`.

1. LibCST applies the transformations and records each edit, keeping formatting and comments.
2. The verifier checks that the output parses, that normal forms match, and that no comment is lost.
3. A failure gives `rejected_by_verification`, and the code is not shown.

Types, tests and differential execution are reported as `not_run`.

### With a language model

`assisted` is `idiomatic` plus names and descriptions suggested by a language model. It is off unless the
operator [turns it on](ENVIRONMENT.md#ai-assistance), and nothing is sent in the other modes.

1. The worker sends the source to OpenAI or Anthropic and asks for clearer names for local variables, and for
   docstrings where there are none. The model never returns code.
2. `suggest.py` drops every suggestion that is not certain to be harmless: parameters, globals, names
   already in use, names that appear in a string or comment, and functions that use `locals` or `eval`.
3. The verifier numbers each function's own variables in both versions, so consistent renaming
   disappears and anything else still differs.
4. `assistance.status` in the result says what happened: `applied`, `nothing_to_add`, `withheld` or
   `unavailable`. In the last three, only the rules were used.

See [ADR 0011](adr/0011-a-model-suggests-words-not-code.md).

### Tests

Tests execute the original and refactored forms of generated programs and compare the results. They
run only programs that the tests themselves generate. For names, tests rename every variable they can in
standard library modules and compare the compiled instructions. No test contacts a provider.

## Adding a transformation

Follow the [refactoring-rule skill](../.agents/skills/refactoring-rule/SKILL.md).
