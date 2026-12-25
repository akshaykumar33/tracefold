# Analysis and refactoring pipeline

No machine learning model is involved in anything on this page.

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

Tests execute the original and refactored forms of generated programs and compare the results. They
run only programs that the tests themselves generate.

## Adding a transformation

Follow the [refactoring-rule skill](../.agents/skills/refactoring-rule/SKILL.md).
