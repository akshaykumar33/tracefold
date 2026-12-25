import json
from textwrap import dedent
from typing import Any

import jsonschema
import pytest
from conftest import SCHEMAS
from hypothesis import given, settings
from hypothesis import strategies as st

from tracefold_analysis.languages import PARSERS
from tracefold_analysis.report import analyze

UNKNOWN = {"kind": "unknown"}
REPORT_SCHEMA = json.loads((SCHEMAS / "analysis-report.json").read_text())
LANGUAGES = json.loads((SCHEMAS / "languages.json").read_text())
FINDING_RULES = set(json.loads((SCHEMAS / "rules.json").read_text())["findings"])
LONG_BLOCK = "\n".join(f"    total_{n} = first[{n}] + second[{n}] * 2" for n in range(6))


def report_for(source: str, language: str = "python", declaration: Any = None) -> dict[str, Any]:
    report = analyze(language, dedent(source), declaration or UNKNOWN)
    jsonschema.validate(report, REPORT_SCHEMA)
    assert {finding["rule"] for finding in report["findings"]} <= FINDING_RULES
    return report


def rules(source: str, language: str = "python") -> list[tuple[str, int]]:
    return [(f["rule"], f["start_line"]) for f in report_for(source, language)["findings"]]


def only_function(source: str, language: str = "python") -> dict[str, Any]:
    functions = report_for(source, language)["structure"]["functions"]
    assert len(functions) == 1
    result: dict[str, Any] = functions[0]
    return result


def test_registry_matches_the_published_capability_matrix() -> None:
    assert set(PARSERS) == {language["id"] for language in LANGUAGES if language["analysis"]}


@pytest.mark.parametrize("language", sorted(PARSERS))
def test_never_reports_a_score_without_a_validated_model(language: str) -> None:
    report = report_for("x = 1", language)
    assert report["detection"] == {"status": "model_unavailable", "reason": "no_validated_model"}


class TestPythonMetrics:
    def test_counts_each_decision_once(self) -> None:
        function = only_function("""
            def f(a, /, b, *args, c=1, **kwargs):
                if a and b and c:
                    return [x for x in args if x]
                elif b:
                    return 1 if c else 2
                for _ in args:
                    while a:
                        try:
                            pass
                        except ValueError:
                            raise
        """)
        # 1 + if + 2 ands + comprehension + its if + elif + ternary + for + while + except
        assert function["cyclomatic"] == 11
        assert function["parameters"] == 5
        assert function["max_nesting"] == 3

    def test_elif_chain_is_not_nesting(self) -> None:
        chain = "def f(a):\n    if a == 1:\n        pass\n"
        chain += "".join(f"    elif a == {n}:\n        pass\n" for n in range(2, 8))
        assert only_function(chain)["max_nesting"] == 1

    def test_wildcard_case_is_not_a_branch(self) -> None:
        source = "def f(a):\n  match a:\n    case 1: pass\n    case [x]: pass\n    case _: pass\n"
        assert only_function(source)["cyclomatic"] == 3

    def test_inner_function_does_not_inflate_the_outer(self) -> None:
        source = "def outer():\n  def inner(a):\n    if a: pass\n    if a: pass\n  return inner\n"
        functions = report_for(source)["structure"]["functions"]
        assert [function["cyclomatic"] for function in functions] == [1, 3]

    def test_classifies_every_line_exactly_once(self) -> None:
        lines = report_for('# note\n\nx = """a\n\n# not a comment\n"""  # trailing\n')["lines"]
        assert lines == {"total": 6, "code": 3, "comment": 1, "blank": 2}


class TestEcmaScriptMetrics:
    def test_counts_each_decision_once(self) -> None:
        function = only_function(
            """
            function f(a, { b }, ...rest) {
              if (a && b) { for (const x of rest) { while (x ?? a) {} } }
              else if (b || a) { return a ? 1 : 2; }
              switch (a) { case 1: break; case 2: break; default: }
              try {} catch (error) { throw error; }
            }
            """,
            "javascript",
        )
        # 1 + if + && + for + while + ?? + else if + || + ternary + 2 cases + catch
        assert function["cyclomatic"] == 12
        assert function["parameters"] == 3
        assert function["max_nesting"] == 3

    def test_marks_only_the_broken_region_as_unsupported(self) -> None:
        report = report_for("const a = 1;\nconst = = 2;\nconst c = 3;\n", "typescript")
        assert report["syntax"]["status"] == "invalid"
        assert report["syntax"]["error_lines"] == [2]
        assert report["coverage"]["evaluated_lines"] == 2
        assert report["structure"] is not None

    def test_grammar_distinguishes_typescript_from_tsx(self) -> None:
        source = "const a = <b>text</b>;"
        assert report_for(source, "tsx")["syntax"]["status"] == "valid"
        assert report_for(source, "typescript")["syntax"]["status"] == "invalid"


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        ("try:\n  f()\nexcept:\n  pass", [("bare-except", 3), ("swallowed-exception", 3)]),
        ("try:\n  f()\nexcept OSError:\n  log()", []),
        ("def f(a=[], *, b=dict()): ...", [("mutable-default", 1), ("mutable-default", 1)]),
        ("def f(a=(), b=None): ...", []),
        ("a == None or None != b", [("none-equality", 1), ("none-equality", 1)]),
        ("def f():\n  return 1\n  g()", [("unreachable-code", 3)]),
        ("import os\nimport sys\nsys.exit()", [("unused-import", 1)]),
        ("import a.b\na.b.c()", []),
        ("from __future__ import annotations", []),
        ("from x import a as a\nfrom y import *", []),
        ("import typing\n__all__ = ['typing']", []),
    ],
)
def test_python_findings(source: str, expected: list[tuple[str, int]]) -> None:
    assert rules(source) == expected


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        ("if (a == b) {}", [("loose-equality", 1)]),
        ("if (a == null || a != undefined || a === b) {}", []),
        ("try { a() } catch {}", [("swallowed-exception", 1)]),
        ("try { a() } catch { /* expected */ }", []),
        ("function f() { return g();\n function g() {} }", []),
        ("function f() { return 1;\n g(); }", [("unreachable-code", 2)]),
        ("switch (a) { case 1: break; case 2: b(); }", []),
        ("debugger;\nvar a = 1;", [("debugger-statement", 1), ("var-declaration", 2)]),
        ("x = a ? 1 : b ? 2 : 3", [("nested-ternary", 1)]),
    ],
)
def test_ecmascript_findings(source: str, expected: list[tuple[str, int]]) -> None:
    assert rules(source, "javascript") == expected


def test_limits_are_exclusive() -> None:
    def branches(count: int) -> str:
        return "def f(a):\n" + "    if a: g()\n" * count

    assert rules(branches(9)) == []
    assert ("high-complexity", 1) in rules(branches(10))


class TestDuplication:
    def test_reports_a_repeated_block_once(self) -> None:
        source = f"def a(first, second):\n{LONG_BLOCK}\n\ndef b(first, second):\n{LONG_BLOCK}\n"
        duplication = report_for(source)["structure"]["duplication"]
        assert len(duplication["blocks"]) == 1
        assert duplication["duplicated_lines"] == 7
        assert ("duplicate-block", 9) in rules(source)

    def test_ignores_unique_code(self) -> None:
        source = f"def a(first, second):\n{LONG_BLOCK}\n"
        assert report_for(source)["structure"]["duplication"]["blocks"] == []


class TestContribution:
    SOURCE = "a = 1\n\nb = 2\nc = 3\n"

    def contribution(self, declaration: dict[str, Any]) -> tuple[int, int, int]:
        result = report_for(self.SOURCE, declaration=declaration)["contribution"]
        parts = (
            result["declared_ai_lines"],
            result["declared_human_lines"],
            result["unknown_lines"],
        )
        assert sum(parts) == result["basis_lines"] == 3
        return parts

    def test_saying_nothing_leaves_everything_unknown(self) -> None:
        assert self.contribution({"kind": "unknown"}) == (0, 0, 3)

    def test_declaring_some_ai_lines_does_not_call_the_rest_human(self) -> None:
        ranges = [{"start_line": 1, "end_line": 3}]
        assert self.contribution({"kind": "ranges", "ranges": ranges}) == (2, 0, 1)

    def test_overlapping_and_oversized_ranges_count_once(self) -> None:
        ranges = [{"start_line": 1, "end_line": 4}, {"start_line": 3, "end_line": 10**9}]
        assert self.contribution({"kind": "ranges", "ranges": ranges}) == (3, 0, 0)

    def test_explicitly_declaring_no_ai(self) -> None:
        assert self.contribution({"kind": "no_ai"}) == (0, 3, 0)


@pytest.mark.parametrize("source", ["def (", "x = '", "print 'hi'", "\tx\n  y", "(" * 5000])
def test_unparseable_python_is_reported_not_guessed(source: str) -> None:
    report = report_for(source)
    assert report["syntax"]["status"] == "invalid"
    assert report["coverage"]["evaluated_lines"] == 0
    assert report["structure"] is None


@pytest.mark.parametrize("language", sorted(PARSERS))
def test_deep_nesting_does_not_overflow_the_stack(language: str) -> None:
    source = "x = " + "a + " * 20_000 + "a"
    report_for(source, language)


@pytest.mark.parametrize("language", sorted(PARSERS))
def test_report_never_contains_source_text(language: str) -> None:
    source = f"""
        import canary_import
        def canary_function(canary_argument=[]):
            # canary_comment
            return "canary_string" == None
        {"canary_filler = canary_call(canary_value) ;" * 40}
        var canary_variable = canary_a == canary_b;
        try {{ canary_call() }} catch {{ }}
    """
    assert "canary" not in json.dumps(report_for(source, language))


@settings(max_examples=60, deadline=None)
@given(source=st.text(min_size=1, max_size=200).filter(str.strip))
def test_any_text_produces_a_valid_report(source: str) -> None:
    for language in PARSERS:
        jsonschema.validate(analyze(language, source, UNKNOWN), REPORT_SCHEMA)
