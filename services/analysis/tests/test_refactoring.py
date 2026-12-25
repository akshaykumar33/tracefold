import json
import random
import sysconfig
from pathlib import Path
from textwrap import dedent, indent
from typing import Any

import jsonschema
import pytest
from conftest import SCHEMAS
from hypothesis import given, settings
from hypothesis import strategies as st

from tracefold_analysis.refactoring import refactor
from tracefold_analysis.refactoring.verify import verify

RESULT_SCHEMA = json.loads((SCHEMAS / "refactoring-result.json").read_text())
SAFETY = json.loads((SCHEMAS / "rules.json").read_text())["transformations"]


def run(source: str, mode: str = "minimal") -> tuple[dict[str, Any], str | None]:
    result, output = refactor(source, mode)
    jsonschema.validate(result, RESULT_SCHEMA)
    for change in result["transformations"]:
        assert SAFETY[change["rule"]] == change["safety"]
    return result, output


def inside_function(body: str) -> str:
    return "def f(a, b, c):\n" + indent(dedent(body).strip("\n"), "    ") + "\n"


EQUIVALENT = {
    "return-condition": [
        ("if a:\n    return True\nelse:\n    return False", "return bool(a)"),
        ("if a:\n    return True\nreturn False", "return bool(a)"),
        ("if a in b:\n    return True\nreturn False", "return a in b"),
        ("if a == b:\n    return True\nreturn False", "return bool(a == b)"),
        ("if a or b:\n    return False\nreturn True", "return not (a or b)"),
        ("if not a:\n    return False\nreturn True", "return bool(a)"),
        ("if a in b:\n    return False\nreturn True", "return a not in b"),
        ("# why\nif (a):\n    return True\nreturn False", "# why\nreturn bool(a)"),
    ],
    "unnest-else": [
        ("if a:\n    return 1\nelse:\n    b()\n    c()", "if a:\n    return 1\nb()\nc()"),
        (
            "if a:\n    return 1\nelif b:\n    raise c\n# note\nelse:\n    # more\n    c()",
            "if a:\n    return 1\nelif b:\n    raise c\n# note\n# more\nc()",
        ),
    ],
    "merge-nested-if": [
        ("if a:\n    if b:\n        c()", "if a and b:\n    c()"),
        ("if a or b:\n    if c:\n        c()", "if (a or b) and c:\n    c()"),
        ("if a:\n    if b if c else a:\n        c()", "if a and (b if c else a):\n    c()"),
    ],
    "remove-unreachable": [("return a\nb()", "return a")],
    "remove-pass": [("a()\npass\nb()", "a()\nb()"), ("pass\npass", "pass")],
    "negated-operator": [
        ("return not a in b", "return a not in b"),
        ("return not (a is b)", "return a is not b"),
    ],
    "plain-string": [("return f'x' + rf'\\d'", "return 'x' + r'\\d'")],
}


@pytest.mark.parametrize(
    ("rule", "before", "after"),
    [(rule, *case) for rule, cases in EQUIVALENT.items() for case in cases],
)
def test_equivalent_rewrites(rule: str, before: str, after: str) -> None:
    result, output = run(inside_function(before))
    assert result["outcome"] == "proposed"
    assert output == inside_function(after)
    assert rule in {change["rule"] for change in result["transformations"]}


@pytest.mark.parametrize(
    "body",
    [
        # Would turn a generator into a function, or a local into a global.
        "return a\nyield b",
        "return a\na = 1",
        # Would lose a comment.
        "return a\n# explains the code below\nb()",
        "if a:  # why\n    return True\nreturn False",
        "if a:\n    # why\n    if b:\n        c()",
        "a()\npass  # noqa",
        # Would change what runs.
        "if a:\n    b()\nelse:\n    c()",
        "if a:\n    if b:\n        c()\n    b()",
        "if a:\n    if b:\n        c()\nelse:\n    b()",
        "if a:\n    return True\nreturn None",
        "return not a < b",
        "return not a in b in c",
        # Has placeholders or escaped braces, or would become a docstring.
        "return f'{a}' + f'{{}}'",
        "f'text'\nreturn a",
        # Only offered in idiomatic mode.
        "return a == None",
    ],
)
def test_leaves_risky_code_alone(body: str) -> None:
    result, output = run(inside_function(body))
    assert (result["outcome"], output) == ("no_changes", None)


@pytest.mark.parametrize(
    "shadow", ["bool = int", "from x import *", "def bool(x): ...", "import y as bool"]
)
def test_does_not_call_a_shadowed_bool(shadow: str) -> None:
    source = f"{shadow}\ndef f(a):\n    if a:\n        return True\n    return False\n"
    assert run(source)[0]["outcome"] == "no_changes"


def test_idiomatic_mode_labels_changes_that_need_review() -> None:
    source = "import os\nimport sys, json  # used\nx = sys.argv == None or None != json\n"
    result, output = run(source, "idiomatic")
    assert output == "import sys, json  # used\nx = sys.argv is None or None != json\n"
    assert [(c["rule"], c["safety"], c["line"]) for c in result["transformations"]] == [
        ("remove-unused-import", "needs_review", 1),
        ("none-identity", "needs_review", 3),
    ]


def test_removes_only_the_unused_part_of_an_import() -> None:
    _, output = run("from m import (\n    a,\n    b,\n    c,\n)\na(c)\n", "idiomatic")
    assert output is not None
    assert "b" not in output
    compile(output, "output", "exec")


def test_reports_lines_of_the_submitted_source() -> None:
    source = "def f(a):\n    pass\n    a()\n\n\ndef g(a, b):\n    return not a in b\n"
    changes = run(source)[0]["transformations"]
    assert [(change["rule"], change["line"]) for change in changes] == [
        ("remove-pass", 2),
        ("negated-operator", 7),
    ]


def test_preserves_line_endings_and_indentation() -> None:
    _, output = run("def f(a, b):\r\n\tpass\r\n\treturn not a in b\r\n")
    assert output == "def f(a, b):\r\n\treturn a not in b\r\n"


@pytest.mark.parametrize("source", ["def (", "print 'python 2'"])
def test_unparseable_source_yields_no_output(source: str) -> None:
    result, output = run(source)
    assert (result["outcome"], output) == ("unparseable", None)


def test_result_never_contains_source_text() -> None:
    source = "import canary\ndef canary_f(canary_a):\n    pass\n    return f'canary'\n"
    result, output = run(source, "idiomatic")
    assert output is not None
    assert "canary" not in json.dumps(result)


class TestVerifier:
    """The verifier must catch a wrong edit even if the engine produced it."""

    ORIGINAL = "def f(a, b=1):\n    # note\n    if a:\n        return b\n    g(a)\n    return 2\n"

    @pytest.mark.parametrize(
        ("old", "new", "failed"),
        [
            ("b=1", "b=2", "structure"),
            ("return 2", "return 3", "structure"),
            ("    g(a)\n", "", "structure"),
            ("if a", "if not a", "structure"),
            ("def f", "def h", "structure"),
            ("if a", "if a == None", "structure"),
            ("    # note\n", "", "comments"),
            ("return 2", "return (", "syntax"),
        ],
    )
    def test_rejects(self, old: str, new: str, failed: str) -> None:
        checks = verify(self.ORIGINAL, self.ORIGINAL.replace(old, new), include_reviewable=True)
        assert checks[failed] == "failed"

    def test_rejects_creating_a_docstring(self) -> None:
        checks = verify("def f():\n    f'x'\n", "def f():\n    'x'\n", include_reviewable=False)
        assert checks["structure"] == "failed"

    def test_rejects_reviewable_edits_in_minimal_mode(self) -> None:
        checks = verify("a == None", "a is None", include_reviewable=False)
        assert checks["structure"] == "failed"

    def test_does_not_claim_checks_it_did_not_run(self) -> None:
        checks = verify("a", "a", include_reviewable=False)
        assert [checks[name] for name in ("types", "tests", "differential")] == ["not_run"] * 3

    def test_failed_verification_withholds_the_output(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        failing = {"syntax": "passed", "structure": "failed"}
        monkeypatch.setattr(
            "tracefold_analysis.refactoring.verify", lambda *_args, **_kwargs: failing
        )
        result, output = refactor("a()\npass\n", "minimal")
        assert (result["outcome"], output) == ("rejected_by_verification", None)


# Differential testing: run generated programs before and after. `log` records
# every evaluation, so a changed order or a skipped side effect is visible too.

CONDITIONS = st.recursive(
    st.sampled_from(["t(0)", "t(1)", "t(2)", "a", "b == c", "a in [0, b]", "None", "a is b"]),
    lambda inner: st.one_of(
        inner.map(lambda c: f"not {c}"),
        inner.map(lambda c: f"not ({c})"),
        st.tuples(inner, inner).map(lambda p: f"({p[0]} or {p[1]})"),
        st.tuples(inner, inner).map(lambda p: f"{p[0]} and {p[1]}"),
        st.tuples(inner, inner).map(lambda p: f"({p[0]} if {p[1]} else {p[0]})"),
    ),
    max_leaves=4,
)
SIMPLE = st.sampled_from(
    ["pass", "t(3)", "return True", "return False", "return 7", "raise KeyError(f'k')", "c = t(4)"]
)


def _if(parts: tuple[str, str, str | None, str | None]) -> str:
    test, body, other_test, other = parts
    text = f"if {test}:\n{indent(body, '    ')}"
    if other_test and other:
        text += f"\nelif {other_test}:\n{indent(body, '    ')}"
    return f"{text}\nelse:\n{indent(other, '    ')}" if other else text


def _blocks(statement: st.SearchStrategy[str]) -> st.SearchStrategy[str]:
    return st.lists(statement, min_size=1, max_size=3).map("\n".join)


BLOCKS = _blocks(
    st.recursive(
        SIMPLE,
        lambda inner: st.one_of(
            st.tuples(
                CONDITIONS, _blocks(inner), st.none() | CONDITIONS, st.none() | _blocks(inner)
            ).map(_if),
            _blocks(inner).map(lambda body: f"for b in (0, 1):\n{indent(body, '    ')}"),
        ),
        max_leaves=8,
    )
)


def _observe(source: str, arguments: tuple[int, int, int]) -> tuple[str, list[int]]:
    log: list[int] = []

    def t(value: int) -> int:
        log.append(value)
        return value

    scope: dict[str, Any] = {"t": t}
    exec(source, scope)
    try:
        value = scope["f"](*arguments)
        # Compare types as well: True and 1 are equal but not the same result.
        return f"{type(value).__name__} {value}", log
    except (KeyError, UnboundLocalError) as error:
        return repr(error), log


@settings(max_examples=400, deadline=None)
@given(body=BLOCKS)
def test_refactored_programs_behave_identically(body: str) -> None:
    source = inside_function(body)
    result, output = run(source)
    assert result["outcome"] in {"proposed", "no_changes"}
    if output is None:
        return
    for arguments in [(0, 0, 0), (1, 0, 1), (0, 1, 0), (1, 1, 2)]:
        assert _observe(source, arguments) == _observe(output, arguments)


def _standard_library_sample() -> list[Path]:
    root = Path(sysconfig.get_paths()["stdlib"])
    files = [p for p in root.glob("*.py") if 1_000 < p.stat().st_size < 25_000]
    return random.Random(7).sample(sorted(files), 24)


@pytest.mark.parametrize("path", _standard_library_sample(), ids=lambda path: path.name)
def test_real_modules_pass_verification(path: Path) -> None:
    result, output = run(path.read_text(encoding="utf-8"), "idiomatic")
    assert result["outcome"] in {"proposed", "no_changes"}
    if output is not None:
        compile(output, path.name, "exec", dont_inherit=True)
