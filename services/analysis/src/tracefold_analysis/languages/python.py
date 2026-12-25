"""Python adapter, built on CPython's own tokenizer and parser."""

import ast
import io
import keyword
import tokenize
import warnings
from collections.abc import Iterator
from itertools import pairwise

from ..model import (
    Finding,
    FunctionMetrics,
    LineRange,
    ParsedSource,
    Token,
    TokenKind,
    split_lines,
)

type FunctionNode = ast.FunctionDef | ast.AsyncFunctionDef | ast.Lambda

_IGNORED_TOKENS = {
    tokenize.NL,
    tokenize.NEWLINE,
    tokenize.INDENT,
    tokenize.DEDENT,
    tokenize.ENDMARKER,
}
_LITERAL_TOKENS = {tokenize.NUMBER, tokenize.STRING, tokenize.FSTRING_MIDDLE}
_NESTING_NODES = (
    ast.If,
    ast.For,
    ast.AsyncFor,
    ast.While,
    ast.Try,
    ast.TryStar,
    ast.With,
    ast.AsyncWith,
    ast.Match,
)
_BRANCH_NODES = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler, ast.IfExp)
_EXITS = (ast.Return, ast.Raise, ast.Break, ast.Continue)


def parse_tree(source: str) -> ast.Module | None:
    """Parse, or return None for anything CPython cannot parse."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            return ast.parse(source)
        except (SyntaxError, ValueError, RecursionError, MemoryError):
            return None


def _error_line(source: str) -> int:
    try:
        ast.parse(source)
    except SyntaxError as error:
        return max(error.lineno or 1, 1)
    except (ValueError, RecursionError, MemoryError):
        pass
    return 1


def _tokenize(source: str) -> tuple[list[Token], set[int]]:
    tokens: list[Token] = []
    comment_lines: set[int] = set()
    for item in tokenize.generate_tokens(io.StringIO(source).readline):
        if item.type == tokenize.COMMENT:
            comment_lines.add(item.start[0])
        elif item.type not in _IGNORED_TOKENS and item.string:
            kind = TokenKind.OTHER
            if item.type == tokenize.NAME and not keyword.iskeyword(item.string):
                kind = TokenKind.IDENTIFIER
            elif item.type in _LITERAL_TOKENS:
                kind = TokenKind.LITERAL
            tokens.append(Token(item.string, kind, item.start[0], item.end[0]))
    return tokens, comment_lines


def _parameter_count(node: FunctionNode) -> int:
    arguments = node.args
    named = len(arguments.posonlyargs) + len(arguments.args) + len(arguments.kwonlyargs)
    return named + (arguments.vararg is not None) + (arguments.kwarg is not None)


def _decision_points(node: ast.AST) -> int:
    match node:
        case ast.BoolOp():
            return len(node.values) - 1
        case ast.comprehension():
            return 1 + len(node.ifs)
        case ast.match_case():
            is_default = isinstance(node.pattern, ast.MatchAs) and node.pattern.pattern is None
            return 0 if is_default and node.guard is None else 1
        case _ if isinstance(node, _BRANCH_NODES):
            return 1
        case _:
            return 0


def _measure_functions(tree: ast.Module) -> list[FunctionMetrics]:
    """Walk iteratively: hostile input can nest far deeper than the call stack."""
    functions: list[FunctionMetrics] = []
    stack: list[tuple[ast.AST, FunctionMetrics | None, int]] = [(tree, None, 0)]
    while stack:
        node, owner, depth = stack.pop()
        if owner:
            owner.cyclomatic += _decision_points(node)
        # Outer decorators and defaults belong to the enclosing scope, but
        # attributing them to the function itself is close enough to be useful.
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            owner = FunctionMetrics(
                node.lineno, node.end_lineno or node.lineno, _parameter_count(node)
            )
            functions.append(owner)
            depth = 0
        elif isinstance(node, _NESTING_NODES):
            depth += 1
            if owner:
                owner.max_nesting = max(owner.max_nesting, depth)
        for child in ast.iter_child_nodes(node):
            is_elif = (
                isinstance(node, ast.If)
                and isinstance(child, ast.If)
                and node.orelse == [child]
                and child.col_offset == node.col_offset
            )
            stack.append((child, owner, depth - 1 if is_elif else depth))
    return sorted(functions, key=lambda function: function.start_line)


def _span(node: ast.stmt | ast.expr | ast.excepthandler) -> tuple[int, int]:
    return node.lineno, node.end_lineno or node.lineno


def _is_placeholder(statement: ast.stmt) -> bool:
    return isinstance(statement, ast.Pass) or (
        isinstance(statement, ast.Expr)
        and isinstance(statement.value, ast.Constant)
        and statement.value.value is ...
    )


def _handler_findings(node: ast.ExceptHandler) -> Iterator[Finding]:
    if node.type is None:
        yield Finding("bare-except", "warning", node.lineno, node.lineno)
    if all(map(_is_placeholder, node.body)):
        yield Finding("swallowed-exception", "warning", *_span(node))


def _default_findings(node: FunctionNode) -> Iterator[Finding]:
    for default in (*node.args.defaults, *node.args.kw_defaults):
        is_factory_call = (
            isinstance(default, ast.Call)
            and isinstance(default.func, ast.Name)
            and default.func.id in {"list", "dict", "set"}
        )
        if default and (isinstance(default, ast.List | ast.Dict | ast.Set) or is_factory_call):
            yield Finding("mutable-default", "warning", *_span(default))


def _none_equality(node: ast.Compare) -> Iterator[Finding]:
    operands = [node.left, *node.comparators]
    for operator, sides in zip(node.ops, pairwise(operands), strict=True):
        has_none = any(isinstance(side, ast.Constant) and side.value is None for side in sides)
        if has_none and isinstance(operator, ast.Eq | ast.NotEq):
            yield Finding("none-equality", "info", *_span(node))


def _unreachable(node: ast.AST) -> Iterator[Finding]:
    for name in ("body", "orelse", "finalbody"):
        block = getattr(node, name, None)
        if not isinstance(block, list):
            continue
        for index, statement in enumerate(block[:-1]):
            if isinstance(statement, _EXITS):
                yield Finding(
                    "unreachable-code",
                    "warning",
                    block[index + 1].lineno,
                    block[-1].end_lineno or block[-1].lineno,
                )
                break


def imported_name(alias: ast.alias) -> str:
    return alias.asname or alias.name.split(".")[0]


def mentioned_names(tree: ast.Module) -> set[str]:
    """Names the module uses, including words in strings.

    Strings matter because of `__all__`, quoted annotations and doctests.
    """
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Name):
            names.add(node.id)
        elif isinstance(node, ast.Constant) and isinstance(node.value, str):
            words = "".join(c if c.isalnum() or c == "_" else " " for c in node.value)
            names.update(words.split())
    return names


def unused_import_aliases(tree: ast.Module) -> list[tuple[ast.Import | ast.ImportFrom, ast.alias]]:
    """Top-level imports whose name never appears again.

    `import x as x` is the conventional way to mark a re-export, so it counts
    as used. Imports inside try or if blocks are often deliberate probes.
    """
    used = mentioned_names(tree)
    return [
        (statement, alias)
        for statement in tree.body
        if isinstance(statement, ast.Import | ast.ImportFrom)
        and not (isinstance(statement, ast.ImportFrom) and statement.module == "__future__")
        for alias in statement.names
        if alias.name not in ("*", alias.asname) and imported_name(alias) not in used
    ]


def _find_issues(tree: ast.Module) -> Iterator[Finding]:
    for node in ast.walk(tree):
        yield from _unreachable(node)
        if isinstance(node, ast.ExceptHandler):
            yield from _handler_findings(node)
        elif isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.Lambda):
            yield from _default_findings(node)
        elif isinstance(node, ast.Compare):
            yield from _none_equality(node)
    for statement, _alias in unused_import_aliases(tree):
        yield Finding("unused-import", "info", *_span(statement))


def _unparsed(source: str) -> ParsedSource:
    lines = split_lines(source)
    comments = {n for n, text in enumerate(lines, 1) if text.lstrip().startswith("#")}
    return ParsedSource(
        tokens=[],
        comment_lines=comments,
        error_lines=[min(_error_line(source), len(lines))],
        unsupported_regions=[LineRange(1, len(lines))],
        is_parsed=False,
    )


def parse_python(source: str) -> ParsedSource:
    tree = parse_tree(source)
    if tree is None:
        return _unparsed(source)
    try:
        tokens, comment_lines = _tokenize(source)
    except (tokenize.TokenError, SyntaxError):
        return _unparsed(source)
    return ParsedSource(
        tokens=tokens,
        comment_lines=comment_lines,
        functions=_measure_functions(tree),
        findings=list(_find_issues(tree)),
    )
