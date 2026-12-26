"""Confirms a proposed refactoring without trusting the code that made it.

Both versions are parsed with CPython's `ast` and reduced to a normal form in
which each documented equivalence disappears. If anything else differs, the
normal forms differ and the proposal is rejected. This is a structural
argument, not a run of the program: types, tests and differential execution
are reported as `not_run`.
"""

import ast
import copy
import io
import re
import tokenize
from collections import Counter
from collections.abc import Iterator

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


type _Function = ast.FunctionDef | ast.AsyncFunctionDef

_NESTED_SCOPES = (
    *(ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda),
    *(ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp),
)
# With one of these in reach, the name of a local variable can matter.
_READS_NAMES = {"locals", "vars", "dir", "eval", "exec"}
_READS_NAMES |= {"f_locals", "_getframe", "currentframe", "stack"}


def _in_order(node: ast.AST) -> Iterator[ast.AST]:
    yield node
    for child in ast.iter_child_nodes(node):
        yield from _in_order(child)


def _functions(tree: ast.AST) -> list[_Function]:
    return [n for n in _in_order(tree) if isinstance(n, ast.FunctionDef | ast.AsyncFunctionDef)]


def _drop_added_docstrings(before: ast.Module, after: ast.Module) -> None:
    """Forget the docstring of each function that had none before."""
    pairs = zip(_functions(before), _functions(after), strict=False)
    for old, new in pairs:
        had_none = ast.get_docstring(old, clean=False) is None
        if had_none and ast.get_docstring(new, clean=False) is not None and len(new.body) > 1:
            del new.body[0]


def _docstring(node: ast.AST) -> ast.stmt | None:
    if not isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef):
        return None
    return node.body[0] if ast.get_docstring(node, clean=False) is not None else None


def _own_variables(function: _Function) -> list[str]:
    """Variables that only this function binds, and only by plain assignment.

    Anything harder to be sure about keeps its name, so renaming it shows up as
    a difference.
    """
    bound: list[str] = []
    excluded = {
        argument.arg for argument in ast.walk(function.args) if isinstance(argument, ast.arg)
    }

    def visit(node: ast.AST, *, is_nested: bool) -> None:
        if isinstance(node, ast.Attribute) and node.attr in _READS_NAMES:
            raise LookupError
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            # Code inside a string, such as a query, can refer to a variable.
            excluded.update(re.findall(r"\w+", node.value))
        if isinstance(node, ast.Name):
            if node.id in _READS_NAMES:
                raise LookupError
            if not isinstance(node.ctx, ast.Load):
                if is_nested:
                    excluded.add(node.id)
                else:
                    bound.append(node.id)
            return
        # Every other name in the syntax tree is a plain string in some field.
        for _, value in ast.iter_fields(node):
            for item in value if isinstance(value, list) else [value]:
                if isinstance(item, str) and not isinstance(node, _NOT_VARIABLES):
                    excluded.update((item, item.split(".")[0]))
        for child in ast.iter_child_nodes(node):
            if child is not _docstring(node):
                visit(child, is_nested=is_nested or isinstance(node, _NESTED_SCOPES))

    try:
        for statement in function.body:
            if statement is not _docstring(function):
                visit(statement, is_nested=False)
    except LookupError:
        return []
    return [name for name in dict.fromkeys(bound) if name not in excluded]


# Their strings are attribute names, argument names, or text.
_NOT_VARIABLES = (ast.Attribute, ast.keyword, ast.MatchClass, ast.Constant)


def _number_variables(tree: ast.AST) -> None:
    """Replace the names of local variables by numbers, in order of appearance.

    Two functions that differ only in what they call their variables become the
    same. A clash, such as a new name that hides a global, does not.
    """
    count = 0
    for function in _functions(tree):
        numbered = {}
        for name in _own_variables(function):
            numbered[name] = f"${count}"
            count += 1
        for statement in function.body:
            for node in ast.walk(statement):
                if isinstance(node, ast.Name) and node.id in numbered:
                    node.id = numbered[node.id]


def _normal_form(tree: ast.Module, *, include_reviewable: bool, include_names: bool) -> str:
    if include_reviewable:
        _drop_unused_imports(tree)
    normal = _Normalizer(include_reviewable=include_reviewable).visit(tree)
    if include_names:
        # The normalizer can use one node in two places. Numbering needs a tree.
        normal = copy.deepcopy(normal)
        _number_variables(normal)
    return ast.dump(normal)


def _comments(source: str) -> Counter[str]:
    tokens = tokenize.generate_tokens(io.StringIO(source).readline)
    return Counter(token.string for token in tokens if token.type == tokenize.COMMENT)


def verify(
    original: str, output: str, *, include_reviewable: bool, include_names: bool = False
) -> dict[str, str]:
    """`include_names` also accepts renamed local variables and added docstrings."""
    statuses = dict.fromkeys(CHECKS, "not_run")
    before, after = parse_tree(original), parse_tree(output)
    if before is None or after is None:
        return {**statuses, "syntax": "failed"}

    if include_names:
        _drop_added_docstrings(before, after)
    first, second = (
        _normal_form(tree, include_reviewable=include_reviewable, include_names=include_names)
        for tree in (before, after)
    )
    is_same = first == second
    keeps_comments = _comments(original) == _comments(output)
    return {
        **statuses,
        "syntax": "passed",
        "structure": "passed" if is_same else "failed",
        "comments": "passed" if keeps_comments else "failed",
    }
