"""Applies names and docstrings that a language model suggested.

The model never writes code. It names functions by line and proposes words;
everything here treats those as untrusted, and skips any that is not certain to
leave the program's behavior alone. `verify` then confirms the result with its
own scope rules. CPython's `symtable` decides scope here, so that a mistake in
one implementation is not repeated in the other.
"""

import ast
import builtins
import io
import keyword
import re
import symtable
import tokenize
from dataclasses import dataclass, field

import libcst as cst

from ..languages.python import parse_tree
from .transform import Change, Proposal

MAX_DOCSTRING_LENGTH = 200
_NAME = re.compile(r"[a-z][a-z0-9_]{0,39}")
_IMPLICIT_SCOPES = {"lambda", "listcomp", "setcomp", "dictcomp", "genexpr"}
# These can see or create local variables by name.
_DYNAMIC = {
    *("locals", "vars", "dir", "eval", "exec"),
    *("f_locals", "_getframe", "currentframe", "stack"),
}

type _Function = ast.FunctionDef | ast.AsyncFunctionDef


@dataclass(frozen=True, slots=True)
class FunctionSuggestion:
    """`line` is the line of the `def` in the submitted source."""

    line: int
    docstring: str | None = None
    renames: tuple[tuple[str, str], ...] = ()


@dataclass(frozen=True, slots=True)
class Assistance:
    """What the model returned. `functions` is None if it gave no usable answer."""

    model: str | None = None
    functions: tuple[FunctionSuggestion, ...] | None = None


@dataclass(slots=True)
class _Edits:
    docstring: str | None = None
    renames: dict[str, str] = field(default_factory=dict)


def _functions(tree: ast.AST) -> list[_Function]:
    found = [n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef | ast.AsyncFunctionDef)]
    return sorted(found, key=lambda node: (node.lineno, node.col_offset))


def _descendants(table: symtable.SymbolTable) -> list[symtable.SymbolTable]:
    children = table.get_children()
    return [*children, *(nested for child in children for nested in _descendants(child))]


def _function_tables(source: str) -> list[symtable.SymbolTable]:
    tables = _descendants(symtable.symtable(source, "<submission>", "exec"))
    functions = [
        table
        for table in tables
        if isinstance(table, symtable.Function) and table.get_name() not in _IMPLICIT_SCOPES
    ]
    return sorted(functions, key=lambda table: table.get_lineno())


def _names_bound_elsewhere(function: _Function) -> set[str]:
    """Names bound by something other than a plain assignment in this function.

    That includes the variables of comprehensions. CPython runs those inline, so
    `symtable` lists them as if they were the function's own.
    """
    names: set[str] = set()
    for node in ast.walk(function):
        match node:
            case ast.ExceptHandler(name=str(name)) | ast.arg(arg=name):
                names.add(name)
            case ast.MatchAs(name=str(name)) | ast.MatchStar(name=str(name)):
                names.add(name)
            case ast.MatchMapping(rest=str(name)):
                names.add(name)
            case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                names.add(name)
            case ast.ClassDef(name=name):
                names.add(name)
            case ast.Global(names=listed) | ast.Nonlocal(names=listed):
                names.update(listed)
            case ast.ListComp() | ast.SetComp() | ast.DictComp() | ast.GeneratorExp():
                inside = (n for n in ast.walk(node) if isinstance(n, ast.Name))
                names.update(name.id for name in inside if isinstance(name.ctx, ast.Store))
            case ast.alias(name=name, asname=asname):
                names.update({name.split(".")[0], asname or name})
    return names


def _words(text: str) -> set[str]:
    return set(re.findall(r"\w+", text))


def _words_in_strings(function: _Function) -> tuple[set[str], set[str]]:
    """Words in docstrings, and words in every other string.

    Some libraries look a variable up by a name inside a string, as pandas does
    for `frame.query("age > @limit")`. An f-string prints it for `f"{limit=}"`.
    """
    documented = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)
    docstrings = {
        id(node.body[0].value)
        for node in ast.walk(function)
        if isinstance(node, documented) and isinstance(node.body[0], ast.Expr)
    }
    described: set[str] = set()
    used: set[str] = set()
    for node in ast.walk(function):
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            (described if id(node) in docstrings else used).update(_words(node.value))
    return described, used


def _words_in_comments(source: str) -> dict[int, set[str]]:
    tokens = tokenize.generate_tokens(io.StringIO(source).readline)
    return {t.start[0]: _words(t.string) for t in tokens if t.type == tokenize.COMMENT}


def _is_plain_local(table: symtable.SymbolTable, name: str) -> bool:
    if name not in table.get_identifiers():
        return False
    symbol = table.lookup(name)
    if not symbol.is_local() or symbol.is_parameter() or symbol.is_imported():
        return False
    # A nested scope may read the variable, but not have one of the same name.
    nested = [t.lookup(name) for t in _descendants(table) if name in t.get_identifiers()]
    return all(inner.is_free() for inner in nested)


def _names_used(function: _Function) -> set[str]:
    return {
        node.id if isinstance(node, ast.Name) else node.attr
        for node in ast.walk(function)
        if isinstance(node, ast.Name | ast.Attribute)
    }


def _overlap(first: _Function, second: _Function) -> bool:
    return first.lineno <= (second.end_lineno or 0) and second.lineno <= (first.end_lineno or 0)


def _clean_docstring(text: str | None) -> str | None:
    """One line of printable text that needs no escaping, or nothing."""
    line = (text or "").strip()
    is_safe = line.isprintable() and "\\" not in line and '"' not in line
    return line if line and is_safe and len(line) <= MAX_DOCSTRING_LENGTH else None


class _Planner:
    def __init__(self, source: str, tree: ast.Module) -> None:
        self._functions = _functions(tree)
        self._tables = _function_tables(source)
        module = symtable.symtable(source, "<submission>", "exec")
        self._module_names = set(module.get_identifiers())
        self._comments = _words_in_comments(source)
        self._chosen: list[tuple[_Function, str]] = []

    @property
    def is_aligned(self) -> bool:
        return len(self._functions) == len(self._tables)

    @property
    def count(self) -> int:
        return len(self._functions)

    def _names_in_reach(self, function: _Function) -> set[str]:
        """Every name used by this function, those inside it and those around it."""
        names = {new for other, new in self._chosen if _overlap(function, other)}
        for other, table in zip(self._functions, self._tables, strict=True):
            if _overlap(function, other):
                for scope in (table, *_descendants(table)):
                    names.update(scope.get_identifiers())
        return names

    def plan(self, index: int, suggestion: FunctionSuggestion) -> _Edits:
        function, table = self._functions[index], self._tables[index]
        edits = _Edits()
        if ast.get_docstring(function, clean=False) is None:
            edits.docstring = _clean_docstring(suggestion.docstring)
        if _names_used(function) & _DYNAMIC:
            return edits
        special = _names_bound_elsewhere(function)
        described, in_strings = _words_in_strings(function)
        # A comment or docstring that names the variable would become wrong.
        mentioned = described | in_strings
        for line in range(function.lineno, (function.end_lineno or function.lineno) + 1):
            mentioned |= self._comments.get(line, set())
        for old, new in suggestion.renames:
            is_allowed = (
                old not in edits.renames
                and not old.startswith("_")
                and old not in special
                and old not in mentioned
                and _is_plain_local(table, old)
                and _NAME.fullmatch(new) is not None
                and not keyword.iskeyword(new)
                and not keyword.issoftkeyword(new)
                and not hasattr(builtins, new)
                and new not in self._module_names
                and new not in special
                and new not in in_strings
                and new not in self._names_in_reach(function)
            )
            if is_allowed:
                edits.renames[old] = new
                self._chosen.append((function, new))
        return edits


class _Rename(cst.CSTTransformer):
    def __init__(self, renames: dict[str, str]) -> None:
        super().__init__()
        self._renames = renames

    def leave_Name(self, original_node: cst.Name, updated_node: cst.Name) -> cst.Name:
        new = self._renames.get(original_node.value)
        return updated_node.with_changes(value=new) if new else updated_node

    # These hold a `Name` that is not a variable.

    def leave_Attribute(
        self, original_node: cst.Attribute, updated_node: cst.Attribute
    ) -> cst.Attribute:
        return updated_node.with_changes(attr=original_node.attr)

    def leave_Arg(self, original_node: cst.Arg, updated_node: cst.Arg) -> cst.Arg:
        return updated_node.with_changes(keyword=original_node.keyword)

    def leave_MatchKeywordElement(
        self, original_node: cst.MatchKeywordElement, updated_node: cst.MatchKeywordElement
    ) -> cst.MatchKeywordElement:
        return updated_node.with_changes(key=original_node.key)


class _Editor(cst.CSTTransformer):
    def __init__(self, edits: dict[int, _Edits], lines: list[int]) -> None:
        super().__init__()
        self.changes: list[Change] = []
        self._edits = edits
        self._lines = lines
        self._count = 0
        self._open: list[int] = []

    def visit_FunctionDef(self, node: cst.FunctionDef) -> None:
        self._open.append(self._count)
        self._count += 1

    def leave_FunctionDef(
        self, original_node: cst.FunctionDef, updated_node: cst.FunctionDef
    ) -> cst.FunctionDef:
        index = self._open.pop()
        edits = self._edits.get(index)
        if edits is None:
            return updated_node
        line = self._lines[index]
        body = updated_node.body
        if edits.renames:
            # Only the body: defaults and decorators belong to the scope outside.
            renamed = body.visit(_Rename(edits.renames))
            assert isinstance(renamed, cst.BaseSuite)  # noqa: S101 - names cannot remove a block
            body = renamed
            self.changes.extend(Change("rename-local", "equivalent", line) for _ in edits.renames)
        if edits.docstring and isinstance(body, cst.IndentedBlock):
            text = cst.SimpleString(f'"""{edits.docstring}"""')
            docstring = cst.SimpleStatementLine([cst.Expr(text)])
            body = body.with_changes(body=[docstring, *body.body])
            self.changes.append(Change("add-docstring", "needs_review", line))
        return updated_node.with_changes(body=body)


def apply_suggestions(
    source: str, proposal: Proposal, suggestions: tuple[FunctionSuggestion, ...]
) -> Proposal | None:
    """Add the usable suggestions to a rule-based proposal, or return None."""
    before, after = parse_tree(source), parse_tree(proposal.output)
    if before is None or after is None:
        return None
    lines = [function.lineno for function in _functions(before)]
    try:
        planner = _Planner(proposal.output, after)
        # The rules never add, remove or reorder functions, so the position of a
        # function identifies it in both versions.
        if not planner.is_aligned or planner.count != len(lines):
            return None
        edits: dict[int, _Edits] = {}
        for suggestion in suggestions:
            if lines.count(suggestion.line) == 1:
                index = lines.index(suggestion.line)
                if index not in edits:
                    edits[index] = planner.plan(index, suggestion)
        editor = _Editor(edits, lines)
        output = cst.parse_module(proposal.output).visit(editor).code
    except (cst.ParserSyntaxError, SyntaxError, RecursionError):
        return None
    if not editor.changes:
        return None
    changes = sorted([*proposal.changes, *editor.changes], key=lambda c: (c.line, c.rule))
    return Proposal(output, changes)
