"""Confirms a proposed refactoring without trusting the code that made it.

Both versions are parsed with CPython's `ast` and reduced to a normal form in
which each documented equivalence disappears. If anything else differs, the
normal forms differ and the proposal is rejected. This is a structural
argument, not a run of the program: types, tests and differential execution
are reported as `not_run`.
"""

import ast
import io
import tokenize
from collections import Counter

from ..languages.python import parse_tree, unused_import_aliases

CHECKS = ("syntax", "structure", "comments", "types", "tests", "differential")

_EXITS = (ast.Return, ast.Raise, ast.Break, ast.Continue)
_SCOPE_EFFECTS = (
    *(ast.Yield, ast.YieldFrom, ast.Await, ast.NamedExpr, ast.For, ast.AsyncFor),
    *(ast.Import, ast.ImportFrom, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef),
    *(ast.Global, ast.Nonlocal, ast.Match, ast.TypeAlias, ast.ExceptHandler),
)
_BOOL_OPERATORS = (ast.In, ast.NotIn, ast.Is, ast.IsNot)


def _changes_scope(statement: ast.stmt) -> bool:
    for node in ast.walk(statement):
        if isinstance(node, _SCOPE_EFFECTS):
            return True
        if isinstance(node, ast.Name) and not isinstance(node.ctx, ast.Load):
            return True
    return False


def _truth(test: ast.expr) -> ast.expr:
    is_bool = (isinstance(test, ast.UnaryOp) and isinstance(test.op, ast.Not)) or (
        isinstance(test, ast.Compare)
        and len(test.ops) == 1
        and isinstance(test.ops[0], _BOOL_OPERATORS)
    )
    return test if is_bool else ast.Call(ast.Name("bool", ast.Load()), [test], [])


def _conjunction(*tests: ast.expr) -> ast.BoolOp:
    values: list[ast.expr] = []
    for test in tests:
        is_and = isinstance(test, ast.BoolOp) and isinstance(test.op, ast.And)
        values.extend(test.values if is_and else [test])  # type: ignore[attr-defined]
    return ast.BoolOp(ast.And(), values)


def _returned_bool(statement: ast.stmt) -> bool | None:
    match statement:
        case ast.Return(ast.Constant(value)) if isinstance(value, bool):
            return value
    return None


class _Normalizer(ast.NodeTransformer):
    def __init__(self, *, include_reviewable: bool) -> None:
        self._include_reviewable = include_reviewable

    def generic_visit(self, node: ast.AST) -> ast.AST:
        super().generic_visit(node)
        for name in ("body", "orelse", "finalbody"):
            block = getattr(node, name, None)
            if isinstance(block, list) and block:
                setattr(node, name, self._block(block))
        return node

    def _block(self, statements: list[ast.stmt]) -> list[ast.stmt]:
        flat: list[ast.stmt] = []
        for statement in statements:
            flat.extend(self._without_else(statement))
        for index, statement in enumerate(flat):
            dead = flat[index + 1 :]
            if isinstance(statement, _EXITS):
                if not any(map(_changes_scope, dead)):
                    flat = flat[: index + 1]
                break
        if len(flat) > 1:
            flat = [s for s in flat if not isinstance(s, ast.Pass)] or [ast.Pass()]
        return self._with_returned_conditions(flat)

    @staticmethod
    def _without_else(statement: ast.stmt) -> list[ast.stmt]:
        if (
            isinstance(statement, ast.If)
            and statement.orelse
            and isinstance(statement.body[-1], _EXITS)
        ):
            return [ast.If(statement.test, statement.body, []), *statement.orelse]
        return [statement]

    def _with_returned_conditions(self, statements: list[ast.stmt]) -> list[ast.stmt]:
        result: list[ast.stmt] = []
        for statement in statements:
            previous = result[-1] if result else None
            if isinstance(previous, ast.If) and not previous.orelse and len(previous.body) == 1:
                when_true = _returned_bool(previous.body[0])
                when_false = _returned_bool(statement)
                if when_true is not None and when_false is not None and when_true != when_false:
                    test = previous.test
                    result[-1] = ast.Return(_truth(test) if when_true else self._negated(test))
                    continue
            result.append(statement)
        return result

    def _negated(self, test: ast.expr) -> ast.expr:
        if isinstance(test, ast.UnaryOp) and isinstance(test.op, ast.Not):
            return _truth(test.operand)
        return self.visit_UnaryOp(ast.UnaryOp(ast.Not(), test))

    def visit_If(self, node: ast.If) -> ast.AST:
        self.generic_visit(node)
        match node:
            case ast.If(body=[ast.If(orelse=[]) as inner], orelse=[]):
                return ast.If(_conjunction(node.test, inner.test), inner.body, [])
        return node

    def visit_BoolOp(self, node: ast.BoolOp) -> ast.expr:
        self.generic_visit(node)
        return _conjunction(*node.values) if isinstance(node.op, ast.And) else node

    def visit_UnaryOp(self, node: ast.UnaryOp) -> ast.expr:
        self.generic_visit(node)
        match node:
            case ast.UnaryOp(ast.Not(), ast.Compare(left, [ast.In()], right)):
                return ast.Compare(left, [ast.NotIn()], right)
            case ast.UnaryOp(ast.Not(), ast.Compare(left, [ast.Is()], right)):
                return ast.Compare(left, [ast.IsNot()], right)
        return node

    def visit_Compare(self, node: ast.Compare) -> ast.expr:
        self.generic_visit(node)
        if self._include_reviewable:
            match node:
                case ast.Compare(left, [ast.Eq()], [ast.Constant(None)]):
                    return ast.Compare(left, [ast.Is()], node.comparators)
                case ast.Compare(left, [ast.NotEq()], [ast.Constant(None)]):
                    return ast.Compare(left, [ast.IsNot()], node.comparators)
        return node

    def visit_Expr(self, node: ast.Expr) -> ast.stmt:
        # Kept distinct: turning a bare f-string into a string could make it a
        # docstring, and that must show up as a difference.
        if not isinstance(node.value, ast.JoinedStr):
            self.generic_visit(node)
        return node

    def visit_JoinedStr(self, node: ast.JoinedStr) -> ast.expr:
        parts = [part.value for part in node.values if isinstance(part, ast.Constant)]
        if len(parts) == len(node.values):
            return ast.Constant("".join(map(str, parts)))
        self.generic_visit(node)
        return node

    def visit_Constant(self, node: ast.Constant) -> ast.Constant:
        return ast.Constant(node.value)


def _drop_unused_imports(tree: ast.Module) -> None:
    unused = {id(alias) for _, alias in unused_import_aliases(tree)}
    for statement in list(tree.body):
        if isinstance(statement, ast.Import | ast.ImportFrom):
            statement.names = [alias for alias in statement.names if id(alias) not in unused]
            if not statement.names:
                tree.body.remove(statement)


def _normal_form(tree: ast.Module, *, include_reviewable: bool) -> str:
    if include_reviewable:
        _drop_unused_imports(tree)
    return ast.dump(_Normalizer(include_reviewable=include_reviewable).visit(tree))


def _comments(source: str) -> Counter[str]:
    tokens = tokenize.generate_tokens(io.StringIO(source).readline)
    return Counter(token.string for token in tokens if token.type == tokenize.COMMENT)


def verify(original: str, output: str, *, include_reviewable: bool) -> dict[str, str]:
    statuses = dict.fromkeys(CHECKS, "not_run")
    before, after = parse_tree(original), parse_tree(output)
    if before is None or after is None:
        return {**statuses, "syntax": "failed"}

    is_same = _normal_form(before, include_reviewable=include_reviewable) == _normal_form(
        after, include_reviewable=include_reviewable
    )
    keeps_comments = _comments(original) == _comments(output)
    return {
        **statuses,
        "syntax": "passed",
        "structure": "passed" if is_same else "failed",
        "comments": "passed" if keeps_comments else "failed",
    }
