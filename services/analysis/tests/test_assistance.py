"""Suggestions from a language model. No test here contacts one."""

import ast
import dis
import json
import logging
import random
import sysconfig
from collections import Counter
from collections.abc import Callable
from pathlib import Path
from types import CodeType
from typing import Any

import anthropic
import httpx2
import jsonschema
import openai
import pytest
from conftest import SCHEMAS

from tracefold_analysis.assist import MAX_SOURCE_LENGTH, Assistant, ask_anthropic, ask_openai
from tracefold_analysis.refactoring import refactor, suggest
from tracefold_analysis.refactoring.suggest import (
    Assistance,
    FunctionSuggestion,
    apply_suggestions,
)
from tracefold_analysis.refactoring.transform import Proposal
from tracefold_analysis.refactoring.verify import verify
from tracefold_analysis.worker import JsonFormatter

RESULT_SCHEMA = json.loads((SCHEMAS / "refactoring-result.json").read_text())
SAFETY = json.loads((SCHEMAS / "rules.json").read_text())["transformations"]
MODEL = "test-model"


def assisted(source: str, *functions: FunctionSuggestion) -> tuple[dict[str, Any], str | None]:
    result, output = refactor(source, "assisted", Assistance(MODEL, functions))
    jsonschema.validate(result, RESULT_SCHEMA)
    for change in result["transformations"]:
        assert SAFETY[change["rule"]] == change["safety"]
    return result, output


def rename(old: str, new: str, line: int = 1) -> FunctionSuggestion:
    return FunctionSuggestion(line, renames=((old, new),))


def test_applies_names_and_docstrings_next_to_the_rules() -> None:
    source = (
        "def area(w, h):\n    x = w * h  # size\n"
        "    if x == None:\n        return 0\n    return x\n"
    )
    suggestion = FunctionSuggestion(1, "Return the area.", (("x", "result"),))
    result, output = assisted(source, suggestion)
    assert output == (
        'def area(w, h):\n    """Return the area."""\n    result = w * h  # size\n'
        "    if result is None:\n        return 0\n    return result\n"
    )
    assert result["outcome"] == "proposed"
    assert result["assistance"] == {"status": "applied", "model": MODEL}
    assert [change["rule"] for change in result["transformations"]] == [
        *("add-docstring", "rename-local", "none-identity"),
    ]


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        ("def f(a):\n    x = a\n    return lambda: x\n", "return lambda: y"),
        ("def f(a):\n    for x in a:\n        yield x\n", "for y in a:"),
        ("def f(a):\n    with a as x:\n        x.x(x=x)\n", "y.x(x=y)"),
        ("async def f(a):\n    x = await a\n    return x\n", "return y"),
        ("def f(a):\n    x = 1\n    x += a\n    del x\n", "del y"),
        ("def f(a):\n    x: int = a\n    return [x for _ in a]\n", "[y for _ in a]"),
    ],
)
def test_renames_every_use_of_a_variable(source: str, expected: str) -> None:
    result, output = assisted(source, rename("x", "y"))
    assert output
    assert expected in output
    assert result["assistance"]["status"] == "applied"


# In each, giving `x` the name `y` would change the program or a sentence in it.
UNSAFE = {
    "comprehension": "def f(a):\n    x = 1\n    return [x for x in a], x\n",
    "parameter": "def f(x):\n    return x\n",
    "global": "x = 1\ndef f():\n    global x\n    x = 2\n",
    "nonlocal": (
        "def f():\n    x = 1\n    def g():\n        nonlocal x\n        x = 2\n    return g\n"
    ),
    "new name in use": "def f(a):\n    y = 1\n    x = a\n    return x + y\n",
    "new name is a global": "y = 1\ndef f(a):\n    x = a\n    return x + y\n",
    "new name is an undefined global": "def f(a):\n    x = a\n    return x + y\n",
    "new name in a nested function": "def f(a):\n    x = a\n    def g(y):\n        return x\n",
    "same name in a nested function": (
        "def f(a):\n    x = a\n    def g():\n        x = 2\n        return x\n"
    ),
    "locals": "def f(a):\n    x = a\n    return locals()\n",
    "eval": "def f(a):\n    x = a\n    return eval(a)\n",
    "eval as an attribute": "import builtins\ndef f(a):\n    x = a\n    return builtins.eval(a)\n",
    "frame": "import sys\ndef f(a):\n    x = a\n    return sys._getframe()\n",
    "looked up by name in a string": "def f(a):\n    x = 1\n    return a.query('n > @x')\n",
    "new name in a string": "def f(a):\n    x = 1\n    return a.query('n > @y')\n",
    "printed by an f-string": "def f(a):\n    x = a\n    return f'{x=}'\n",
    "comment": "def f(a):\n    x = a  # x is a\n    return x\n",
    "docstring": "def f(a):\n    '''Let x be a.'''\n    x = a\n    return x\n",
    "exception": (
        "def f(a):\n    try:\n        a()\n    except OSError as x:\n        raise a from x\n"
    ),
    "import": "def f():\n    import x\n    return x\n",
    "pattern": "def f(a):\n    match a:\n        case [x]:\n            return x\n",
    "nested function": "def f(a):\n    def x():\n        return a\n    return x\n",
    "class body": "class C:\n    x = 1\n    def f(self):\n        return self.x\n",
}


@pytest.mark.parametrize("name", UNSAFE)
def test_leaves_a_variable_that_is_not_safe_to_rename(name: str) -> None:
    source = UNSAFE[name]
    line = source[: source.index("def f")].count("\n") + 1
    result, output = assisted(source, rename("x", "y", line))
    assert output is None
    assert result["assistance"]["status"] == "nothing_to_add"


@pytest.mark.parametrize(
    "new", ["", "Y", "_y", "class", "match", "list", "y z", "y;import os", "y\n", "é", "y" * 41]
)
def test_ignores_an_unusable_name(new: str) -> None:
    result, output = assisted("def f(a):\n    x = a\n    return x\n", rename("x", new))
    assert (result["outcome"], output) == ("no_changes", None)


@pytest.mark.parametrize(
    "text", ["", " ", 'Say """hi""".', "Back\\slash", "Two\nlines", "Null\0", "a" * 201]
)
def test_ignores_an_unusable_docstring(text: str) -> None:
    result, output = assisted("def f(a):\n    return a\n", FunctionSuggestion(1, text))
    assert (result["outcome"], output) == ("no_changes", None)


def test_ignores_functions_that_do_not_exist_or_are_described() -> None:
    source = "def f(a):\n    '''Known.'''\n    return a\n"
    result, _ = assisted(source, FunctionSuggestion(1, "New."), FunctionSuggestion(9, "New."))
    assert result["assistance"]["status"] == "nothing_to_add"


def test_two_variables_cannot_get_one_name() -> None:
    source = "def f(a):\n    x = a\n    z = 2\n    return x, z\n"
    _, output = assisted(source, FunctionSuggestion(1, None, (("x", "y"), ("z", "y"))))
    assert output == "def f(a):\n    y = a\n    z = 2\n    return y, z\n"


@pytest.mark.parametrize(
    ("assistance", "status"),
    [(Assistance(), "unavailable"), (Assistance(MODEL, ()), "nothing_to_add")],
)
def test_falls_back_to_the_rules(assistance: Assistance, status: str) -> None:
    source = "def f(a, b):\n    return not a in b\n"
    result, output = refactor(source, "assisted", assistance)
    jsonschema.validate(result, RESULT_SCHEMA)
    assert output == "def f(a, b):\n    return a not in b\n"
    assert result["assistance"]["status"] == status


def test_falls_back_to_the_rules_when_checks_fail(monkeypatch: pytest.MonkeyPatch) -> None:
    # Break the editor: it also renames attributes, which changes the program.
    monkeypatch.delattr(suggest._Rename, "leave_Attribute")
    source = "def f(a, b):\n    x = a.x\n    return not x in b\n"
    result, output = assisted(source, rename("x", "y"))
    assert result["assistance"]["status"] == "withheld"
    assert output == "def f(a, b):\n    x = a.x\n    return x not in b\n"


def test_source_that_does_not_parse() -> None:
    result, output = assisted("def f(:\n", rename("x", "y"))
    assert (result["outcome"], output) == ("unparseable", None)


# The verifier on its own, given changes that the editor would never make.
TAMPERED = [
    ("def f(a):\n    x = a\n    return x\n", "def f(a):\n    y = a\n    return x\n"),
    ("def f(a):\n    x = a\n    return x + y\n", "def f(a):\n    y = a\n    return y + y\n"),
    ("def f(a, b):\n    return a\n", "def f(b, a):\n    return b\n"),
    ("def f(a):\n    return a\n", "def f(b):\n    return b\n"),
    (
        "def f(a):\n    x = 1\n    z = 2\n    return x\n",
        "def f(a):\n    x = 1\n    z = 2\n    return z\n",
    ),
    ("def f(a):\n    x = a\n    return a.x\n", "def f(a):\n    y = a\n    return a.y\n"),
    ("def f(a):\n    x = 1\n    a(x=x)\n", "def f(a):\n    y = 1\n    a(y=y)\n"),
    ("def f(a):\n    x = 1\n    a.eval('x')\n", "def f(a):\n    y = 1\n    a.eval('x')\n"),
    ("def f(a):\n    x = 1\n    a.q('@x')\n", "def f(a):\n    y = 1\n    a.q('@x')\n"),
    ("def f(a):\n    x = 1\n    a.q('@y')\n", "def f(a):\n    y = 1\n    a.q('@y')\n"),
    ("def f(a):\n    x = 1\n    return len(a)\n", "def f(a):\n    len = 1\n    return len(a)\n"),
    ("def f():\n    '''Old.'''\n    return 1\n", "def f():\n    '''New.'''\n    return 1\n"),
    ("def f():\n    '''Old.'''\n    return 1\n", "def f():\n    return 1\n"),
    ("def f():\n    '''Old.'''\n", "def f():\n    '''New.'''\n    '''Old.'''\n"),
    ("class C:\n    x = 1\n", "class C:\n    '''New.'''\n    x = 1\n"),
    ("x = 1\n", "'''New.'''\nx = 1\n"),
    ("x = 1\n", "y = 1\n"),
    ("def f():\n    return 1\n", "def f():\n    '''New.'''\n    return 2\n"),
    ("def f():\n    return 1\n", "def f():\n    '''New.'''\n    print()\n    return 1\n"),
    ("def f():\n    return 1\n", "def f():\n    return 1\ndef g():\n    '''New.'''\n"),
]


@pytest.mark.parametrize(("before", "after"), TAMPERED)
def test_verifier_rejects_any_other_change(before: str, after: str) -> None:
    checks = verify(before, after, include_reviewable=True, include_names=True)
    assert checks["structure"] == "failed"


def test_names_are_only_accepted_when_asked_for() -> None:
    before, after = "def f(a):\n    x = a\n", "def f(a):\n    y = a\n"
    assert verify(before, after, include_reviewable=True)["structure"] == "failed"
    checks = verify(before, after, include_reviewable=True, include_names=True)
    assert checks["structure"] == "passed"


def _modules() -> list[Path]:
    root = Path(sysconfig.get_paths()["stdlib"])
    files = [p for p in root.glob("*.py") if 1_000 < p.stat().st_size < 40_000]
    return random.Random(11).sample(sorted(files), 24)


PREFIX = "renamed_"


def _everything(source: str, docstring: str | None) -> tuple[FunctionSuggestion, ...]:
    """Ask for a new name for every variable of every function."""
    return tuple(
        FunctionSuggestion(
            node.lineno,
            docstring,
            tuple(
                (n, PREFIX + n)
                for n in sorted({x.id for x in ast.walk(node) if isinstance(x, ast.Name)})
            ),
        )
        for node in ast.walk(ast.parse(source))
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef)
    )


def _instructions(code: CodeType) -> list[Counter[tuple[str, str]]]:
    """What each function does, whatever its variables are called.

    Counted rather than listed, because CPython orders closures by name.
    """
    own = Counter(
        (i.opname, "code" if isinstance(i.argval, CodeType) else str(i.argval).replace(PREFIX, ""))
        for i in dis.get_instructions(code)
    )
    nested = [constant for constant in code.co_consts if isinstance(constant, CodeType)]
    return [own, *(counted for inner in nested for counted in _instructions(inner))]


@pytest.mark.parametrize("path", _modules(), ids=lambda path: path.name)
def test_real_modules_compile_to_the_same_instructions(path: Path) -> None:
    source = path.read_text(encoding="utf-8")
    only_names = apply_suggestions(source, Proposal(source, []), _everything(source, None))
    if only_names is not None:
        before = compile(source, "m", "exec", dont_inherit=True)
        after = compile(only_names.output, "m", "exec", dont_inherit=True)
        assert _instructions(before) == _instructions(after)

    suggestions = _everything(source, "Do something.")
    result, output = refactor(source, "assisted", Assistance(MODEL, suggestions))
    assert result["assistance"]["status"] in {"applied", "nothing_to_add"}
    if output is not None:
        compile(output, path.name, "exec", dont_inherit=True)


SOURCE = "def canary(a):\n    x = a\n    return x\n"
NUMBERED = "1: def canary(a):\n2:     x = a\n3:     return x\n4: "
ANSWER = json.dumps(
    {"functions": [{"line": 1, "docstring": None, "renames": [{"old": "x", "new": "y"}]}]}
)

type Handler = Callable[[httpx2.Request], httpx2.Response]


def assistant(provider: str, handler: Handler) -> Assistant:
    http_client = httpx2.Client(transport=httpx2.MockTransport(handler))
    if provider == "openai":
        return Assistant(ask_openai(openai.OpenAI(api_key="k", http_client=http_client), MODEL))
    client = anthropic.Anthropic(api_key="k", http_client=http_client)
    return Assistant(ask_anthropic(client, MODEL))


def from_openai(text: str, status: str = "completed", kind: str = "output_text") -> Handler:
    part = {"type": kind, "refusal" if kind == "refusal" else "text": text, "annotations": []}
    message = {"id": "m", "type": "message", "role": "assistant", "status": status}
    body = {
        **{"id": "resp_1", "object": "response", "created_at": 0, "model": MODEL},
        **{"status": status, "output": [{**message, "content": [part]}] if text else []},
    }
    return lambda _: httpx2.Response(200, json=body)


def from_anthropic(text: str, stop_reason: str = "end_turn") -> Handler:
    content = [{"type": "text", "text": text}] if text else []
    message = {
        **{"id": "msg_1", "type": "message", "role": "assistant", "model": MODEL},
        **{"content": content, "stop_reason": stop_reason, "stop_sequence": None},
        "usage": {"input_tokens": 1, "output_tokens": 1},
    }
    return lambda _: httpx2.Response(200, json=message)


REPLIES: dict[str, Callable[[str], Handler]] = {
    "openai": from_openai,
    "anthropic": from_anthropic,
}


def request_to(provider: str) -> dict[str, Any]:
    requests: list[httpx2.Request] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        requests.append(request)
        return REPLIES[provider](ANSWER)(request)

    assistance = assistant(provider, handler).suggest(SOURCE)
    assert assistance == Assistance(MODEL, (FunctionSuggestion(1, None, (("x", "y"),)),))
    [request] = requests
    body: dict[str, Any] = json.loads(request.content)
    return body


def test_asks_openai_for_structured_suggestions_and_not_to_store_them() -> None:
    body = request_to("openai")
    assert body["input"] == NUMBERED
    assert body["text"]["format"]["type"] == "json_schema"
    assert body["text"]["format"]["strict"] is True
    assert body["store"] is False


def test_asks_anthropic_for_structured_suggestions() -> None:
    body = request_to("anthropic")
    assert body["messages"] == [{"role": "user", "content": NUMBERED}]
    assert body["output_config"]["format"]["type"] == "json_schema"


def _timeout(_: httpx2.Request) -> httpx2.Response:
    raise httpx2.ReadTimeout("canary")


BROKEN: list[Handler] = [
    _timeout,
    lambda _: httpx2.Response(401, json={"error": {"message": "canary"}}),
    lambda _: httpx2.Response(503, json={"error": {"message": "canary"}}),
    lambda _: httpx2.Response(429, json={"error": {"code": "a canary", "type": "a canary"}}),
    lambda _: httpx2.Response(200, text="canary"),
    lambda _: httpx2.Response(200, json={"canary": 1}),
]


@pytest.mark.parametrize(
    ("provider", "handler"),
    [
        *(("openai", handler) for handler in BROKEN),
        ("openai", from_openai("canary", kind="refusal")),
        ("openai", from_openai('{"functions": [{"canary', "incomplete")),
        ("openai", from_openai(ANSWER, "incomplete")),
        ("openai", from_openai('{"canary": 1}')),
        ("openai", from_openai("")),
        *(("anthropic", handler) for handler in BROKEN),
        ("anthropic", from_anthropic("", "refusal")),
        ("anthropic", from_anthropic("", "schema_enforcement_failed")),
        ("anthropic", from_anthropic('{"functions": [{"canary', "max_tokens")),
        ("anthropic", from_anthropic(ANSWER, "max_tokens")),
        ("anthropic", from_anthropic('{"canary": 1}')),
    ],
)
def test_a_failure_gives_no_suggestions_and_logs_no_source(
    provider: str, handler: Handler, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO, "tracefold.worker")
    assert assistant(provider, handler).suggest(SOURCE) == Assistance()
    lines = [JsonFormatter().format(r) for r in caplog.records if r.name == "tracefold.worker"]
    assert json.loads(lines[-1])["event"] == "assistance_unavailable"
    assert "canary" not in "".join(lines)


@pytest.mark.parametrize(
    ("provider", "error", "code"),
    [
        ("openai", {"code": "credit_balance_exhausted"}, "credit_balance_exhausted"),
        ("anthropic", {"type": "rate_limit_error"}, "rate_limit_error"),
    ],
)
def test_logs_the_code_that_the_provider_gives(
    provider: str, error: dict[str, str], code: str, caplog: pytest.LogCaptureFixture
) -> None:
    body = {"error": {**error, "message": "canary"}}
    assistant(provider, lambda _: httpx2.Response(429, json=body)).suggest(SOURCE)
    [record] = [r for r in caplog.records if r.name == "tracefold.worker"]
    logged = json.loads(JsonFormatter().format(record))
    assert (logged["reason"], logged["code"]) == ("RateLimitError", code)


@pytest.mark.parametrize("provider", REPLIES)
def test_a_failure_is_not_retried(provider: str) -> None:
    calls: list[int] = []

    def handler(_: httpx2.Request) -> httpx2.Response:
        calls.append(1)
        return httpx2.Response(503)

    assistant(provider, handler).suggest(SOURCE)
    assert len(calls) == 1


def test_long_source_is_not_sent() -> None:
    def handler(_: httpx2.Request) -> httpx2.Response:
        raise AssertionError("sent")

    long = "#" * (MAX_SOURCE_LENGTH + 1)
    assert assistant("openai", handler).suggest(long) == Assistance()
