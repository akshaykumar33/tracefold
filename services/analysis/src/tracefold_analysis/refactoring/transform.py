"""Proposes edits on a LibCST tree, which keeps comments and formatting.

Rules err towards leaving code alone: anything that would lose a comment or
depends on facts the file does not contain is skipped.
"""

import ast
from collections.abc import Sequence
from dataclasses import dataclass

import libcst as cst
from libcst import matchers as m
from libcst.metadata import MetadataWrapper, PositionProvider

from ..languages.python import parse_tree, unused_import_aliases

_EXITS = (cst.Return, cst.Raise, cst.Break, cst.Continue)

# Removing one of these from unreachable code would still change the function:
# a yield makes it a generator, and a binding makes a name local.
_SCOPE_EFFECTS = m.OneOf(
    m.Yield(),
    m.Await(),
    m.Assign(),
    m.AugAssign(),
    m.AnnAssign(),
    m.NamedExpr(),
    m.For(),
    m.AsName(),
    m.Import(),
    m.ImportFrom(),
    m.FunctionDef(),
    m.ClassDef(),
    m.Del(),
    m.Global(),
    m.Nonlocal(),
    m.Match(),
    m.TypeAlias(),
)


@dataclass(frozen=True, slots=True)
class Change:
    rule: str
    safety: str
    line: int


@dataclass(frozen=True, slots=True)
class Proposal:
    output: str
    changes: list[Change]


def _has_comment(*nodes: cst.CSTNode) -> bool:
    return any(m.findall(node, m.Comment()) for node in nodes)


def _is_multiline(node: cst.CSTNode) -> bool:
    return "\n" in cst.Module(body=[]).code_for_node(node)


def _statements(block: cst.BaseSuite) -> Sequence[cst.BaseStatement]:
    return block.body if isinstance(block, cst.IndentedBlock) else ()


def _is_exit(statement: cst.BaseStatement) -> bool:
    return isinstance(statement, cst.SimpleStatementLine) and isinstance(statement.body[-1], _EXITS)


def _always_exits(block: cst.BaseSuite) -> bool:
    if isinstance(block, cst.SimpleStatementSuite):
        return isinstance(block.body[-1], _EXITS)
    statements = _statements(block)
    return bool(statements) and _is_exit(statements[-1])


def _is_pass(statement: cst.BaseStatement) -> bool:
    return m.matches(statement, m.SimpleStatementLine(body=[m.Pass()]))


def _returned_bool(statements: Sequence[cst.BaseStatement]) -> bool | None:
    """The constant returned by a block that does nothing else."""
    if len(statements) == 1:
        for value in (True, False):
            pattern = m.SimpleStatementLine(body=[m.Return(value=m.Name(str(value)))])
            if m.matches(statements[0], pattern):
                return value
    return None


def _needs_parentheses(node: cst.BaseExpression, *, inside_not: bool) -> bool:
    if node.lpar:
        return False
    loose = (cst.IfExp, cst.Lambda, cst.NamedExpr)
    if isinstance(node, loose):
        return True
    if not isinstance(node, cst.BooleanOperation):
        return False
    return inside_not or isinstance(node.operator, cst.Or)


def _parenthesized(node: cst.BaseExpression, *, inside_not: bool = False) -> cst.BaseExpression:
    if not _needs_parentheses(node, inside_not=inside_not):
        return node
    return node.with_changes(lpar=[cst.LeftParen()], rpar=[cst.RightParen()])


def _negated_membership(node: cst.CSTNode) -> cst.Comparison | None:
    """`not a in b` as `a not in b`, and likewise for `is`."""
    if not (isinstance(node, cst.UnaryOperation) and isinstance(node.operator, cst.Not)):
        return None
    comparison = node.expression
    if not (isinstance(comparison, cst.Comparison) and len(comparison.comparisons) == 1):
        return None
    target = comparison.comparisons[0]
    operator: cst.BaseCompOp
    match target.operator:
        case cst.In(whitespace_before=before, whitespace_after=after):
            operator = cst.NotIn(whitespace_before=before, whitespace_after=after)
        case cst.Is(whitespace_before=before, whitespace_after=after):
            operator = cst.IsNot(whitespace_before=before, whitespace_after=after)
        case _:
            return None
    keep_inner = _is_multiline(comparison)
    return comparison.with_changes(
        comparisons=[target.with_changes(operator=operator)],
        lpar=[*node.lpar, *(comparison.lpar if keep_inner else ())],
        rpar=[*(comparison.rpar if keep_inner else ()), *node.rpar],
    )


def _is_always_bool(node: cst.BaseExpression) -> bool:
    """True for operators whose result Python itself converts to bool."""
    if isinstance(node, cst.UnaryOperation):
        return isinstance(node.operator, cst.Not)
    return (
        isinstance(node, cst.Comparison)
        and len(node.comparisons) == 1
        and isinstance(node.comparisons[0].operator, cst.In | cst.NotIn | cst.Is | cst.IsNot)
    )


def _as_bool(test: cst.BaseExpression) -> cst.BaseExpression:
    if _is_always_bool(test):
        return test
    argument = test.with_changes(lpar=test.lpar[1:], rpar=test.rpar[:-1]) if test.lpar else test
    return cst.Call(cst.Name("bool"), [cst.Arg(argument)])


def _negate(test: cst.BaseExpression) -> cst.BaseExpression:
    if isinstance(test, cst.UnaryOperation) and isinstance(test.operator, cst.Not):
        return _as_bool(test.expression)
    negation = cst.UnaryOperation(cst.Not(), _parenthesized(test, inside_not=True))
    return _negated_membership(negation) or negation


def _binds_bool(tree: ast.Module) -> bool:
    """Whether `bool` might not mean the builtin somewhere in this file."""
    for node in ast.walk(tree):
        match node:
            case ast.Name("bool", ast.Store() | ast.Del()) | ast.arg("bool"):
                return True
            case ast.alias("bool" | "*", None) | ast.alias(asname="bool"):
                return True
            case ast.FunctionDef("bool") | ast.AsyncFunctionDef("bool") | ast.ClassDef("bool"):
                return True
            case ast.MatchAs(name="bool") | ast.MatchStar("bool") | ast.MatchMapping(rest="bool"):
                return True
            case ast.ExceptHandler(name="bool"):
                return True
    return False


class _Refactoring(cst.CSTTransformer):
    METADATA_DEPENDENCIES = (PositionProvider,)

    def __init__(
        self, *, can_use_bool: bool, include_reviewable: bool, unused_imports: set[tuple[int, str]]
    ) -> None:
        super().__init__()
        self.changes: list[Change] = []
        self._can_use_bool = can_use_bool
        self._include_reviewable = include_reviewable
        self._unused_imports = unused_imports
        self._bare_strings: set[cst.CSTNode] = set()
        self._dropped_lines: set[cst.CSTNode] = set()

    def _line(self, original: cst.CSTNode) -> int:
        return int(self.get_metadata(PositionProvider, original).start.line)

    def _record(self, rule: str, original: cst.CSTNode, safety: str = "equivalent") -> None:
        self.changes.append(Change(rule, safety, self._line(original)))

    # Blocks. Children never disappear before their block is left, so the
    # original and updated statement lists line up one to one.

    def leave_IndentedBlock(
        self, original_node: cst.IndentedBlock, updated_node: cst.IndentedBlock
    ) -> cst.IndentedBlock:
        body = self._rewrite_block(original_node.body, updated_node.body)
        return updated_node.with_changes(body=body)

    def leave_Module(self, original_node: cst.Module, updated_node: cst.Module) -> cst.Module:
        body = self._rewrite_block(original_node.body, updated_node.body)
        return updated_node.with_changes(body=body)

    def _rewrite_block(
        self, original: Sequence[cst.BaseStatement], updated: Sequence[cst.BaseStatement]
    ) -> list[cst.BaseStatement]:
        aligned = zip(original, updated, strict=True)
        pairs = [pair for pair in aligned if pair[0] not in self._dropped_lines]
        pairs = self._without_pass(pairs)
        result: list[tuple[cst.BaseStatement, cst.BaseStatement]] = []
        index = 0
        while index < len(pairs):
            source, statement = pairs[index]
            following = pairs[index + 1][1] if index + 1 < len(pairs) else None
            if isinstance(statement, cst.If):
                returned = self._as_return(statement, following)
                if returned:
                    self._record("return-condition", source)
                    result.append((source, returned))
                    index += 1 if statement.orelse else 2
                    continue
                flattened = self._without_else(source, statement)
                if flattened:
                    result.extend((source, part) for part in flattened)
                    index += 1
                    continue
            result.append((source, statement))
            index += 1
        # Last, because unnesting an else can expose more unreachable code.
        return [statement for _, statement in self._without_unreachable(result)]

    def _without_unreachable(
        self, pairs: list[tuple[cst.BaseStatement, cst.BaseStatement]]
    ) -> list[tuple[cst.BaseStatement, cst.BaseStatement]]:
        for index, (_, statement) in enumerate(pairs[:-1]):
            if not _is_exit(statement):
                continue
            dead = pairs[index + 1 :]
            nodes = [node for _, node in dead]
            if _has_comment(*nodes) or any(m.findall(node, _SCOPE_EFFECTS) for node in nodes):
                return pairs
            self._record("remove-unreachable", dead[0][0])
            return pairs[: index + 1]
        return pairs

    def _without_pass(
        self, pairs: list[tuple[cst.BaseStatement, cst.BaseStatement]]
    ) -> list[tuple[cst.BaseStatement, cst.BaseStatement]]:
        kept = list(pairs)
        for pair in pairs:
            if len(kept) > 1 and _is_pass(pair[1]) and not _has_comment(pair[1]):
                kept.remove(pair)
                self._record("remove-pass", pair[0])
        return kept

    def _as_return(
        self, statement: cst.If, following: cst.BaseStatement | None
    ) -> cst.SimpleStatementLine | None:
        """`if c: return True` / `return False`, with or without an else."""
        if statement.orelse is None:
            otherwise = [following] if following else []
        elif isinstance(statement.orelse, cst.Else):
            otherwise = list(_statements(statement.orelse.body))
        else:
            return None
        when_true = _returned_bool(_statements(statement.body))
        when_false = _returned_bool(otherwise)
        if when_true is None or when_false is None or when_true == when_false:
            return None
        if _has_comment(statement.with_changes(leading_lines=[]), *otherwise):
            return None
        value = _as_bool(statement.test) if when_true else _negate(statement.test)
        if not self._can_use_bool and m.matches(value, m.Call(m.Name("bool"))):
            return None
        return cst.SimpleStatementLine([cst.Return(value)], leading_lines=statement.leading_lines)

    def _without_else(
        self, source: cst.BaseStatement, statement: cst.If
    ) -> list[cst.BaseStatement] | None:
        branches = [statement]
        while isinstance(branches[-1].orelse, cst.If):
            branches.append(branches[-1].orelse)
        final = branches[-1].orelse
        if final is None or not all(_always_exits(branch.body) for branch in branches):
            return None
        block = final.body
        if not isinstance(block, cst.IndentedBlock) or _has_comment(block.header, *block.footer):
            return None

        without: cst.If | None = None
        for branch in reversed(branches):
            without = branch.with_changes(orelse=without)
        first, *rest = block.body
        leading = [*final.leading_lines, *getattr(first, "leading_lines", ())]
        self._record("unnest-else", self._original_else(source))
        assert without is not None  # noqa: S101 - `branches` is never empty
        return [without, first.with_changes(leading_lines=leading), *rest]

    @staticmethod
    def _original_else(statement: cst.BaseStatement) -> cst.CSTNode:
        node: cst.CSTNode = statement
        while isinstance(node, cst.If) and node.orelse:
            node = node.orelse
        return node

    # Single statements and expressions.

    def leave_If(self, original_node: cst.If, updated_node: cst.If) -> cst.If:
        block = updated_node.body
        if updated_node.orelse or not isinstance(block, cst.IndentedBlock) or len(block.body) != 1:
            return updated_node
        inner = block.body[0]
        if not isinstance(inner, cst.If) or inner.orelse:
            return updated_node
        header_lines = (block.header, *block.footer, *inner.leading_lines)
        if _has_comment(*header_lines) or not isinstance(inner.body, cst.IndentedBlock):
            return updated_node
        self._record("merge-nested-if", original_node)
        both = cst.BooleanOperation(
            _parenthesized(updated_node.test), cst.And(), _parenthesized(inner.test)
        )
        return updated_node.with_changes(
            test=both,
            body=inner.body,
            whitespace_before_test=cst.SimpleWhitespace(" "),
        )

    def leave_UnaryOperation(
        self, original_node: cst.UnaryOperation, updated_node: cst.UnaryOperation
    ) -> cst.BaseExpression:
        comparison = _negated_membership(updated_node)
        if comparison is None or _has_comment(updated_node):
            return updated_node
        self._record("negated-operator", original_node)
        return comparison

    def visit_Expr(self, node: cst.Expr) -> None:
        # As a statement of its own, a plain string could become a docstring.
        self._bare_strings.update(m.findall(node, m.FormattedString()))

    def leave_FormattedString(
        self, original_node: cst.FormattedString, updated_node: cst.FormattedString
    ) -> cst.BaseExpression:
        texts = [p.value for p in updated_node.parts if isinstance(p, cst.FormattedStringText)]
        text = "".join(texts)
        has_placeholder = len(texts) != len(updated_node.parts) or "{" in text or "}" in text
        if has_placeholder or original_node in self._bare_strings:
            return updated_node
        self._record("plain-string", original_node)
        prefix = updated_node.start.replace("f", "").replace("F", "")
        return cst.SimpleString(
            f"{prefix}{text}{updated_node.end}", lpar=updated_node.lpar, rpar=updated_node.rpar
        )

    def leave_Comparison(
        self, original_node: cst.Comparison, updated_node: cst.Comparison
    ) -> cst.BaseExpression:
        if not self._include_reviewable or len(updated_node.comparisons) != 1:
            return updated_node
        target = updated_node.comparisons[0]
        if not m.matches(target.comparator, m.Name("None")):
            return updated_node
        operator: cst.BaseCompOp
        match target.operator:
            case cst.Equal(whitespace_before=before, whitespace_after=after):
                operator = cst.Is(*map(_at_least_one_space, (before, after)))
            case cst.NotEqual(whitespace_before=before, whitespace_after=after):
                spaces = map(_at_least_one_space, (before, after))
                operator = cst.IsNot(whitespace_before=next(spaces), whitespace_after=next(spaces))
            case _:
                return updated_node
        self._record("none-identity", original_node, "needs_review")
        return updated_node.with_changes(comparisons=[target.with_changes(operator=operator)])

    def leave_SimpleStatementLine(
        self, original_node: cst.SimpleStatementLine, updated_node: cst.SimpleStatementLine
    ) -> cst.SimpleStatementLine:
        """Drop unused names, or mark the whole line for its block to remove."""
        if not self._include_reviewable or len(updated_node.body) != 1:
            return updated_node
        statement = updated_node.body[0]
        if not isinstance(statement, cst.Import | cst.ImportFrom) or _has_comment(updated_node):
            return updated_node
        if isinstance(statement.names, cst.ImportStar):
            return updated_node
        line = self._line(original_node)
        kept = [a for a in statement.names if (line, _bound_name(a)) not in self._unused_imports]
        for _ in range(len(statement.names) - len(kept)):
            self._record("remove-unused-import", original_node, "needs_review")
        if len(kept) == len(statement.names):
            return updated_node
        if not kept:
            self._dropped_lines.add(original_node)
            return updated_node
        kept[-1] = kept[-1].with_changes(comma=cst.MaybeSentinel.DEFAULT)
        return updated_node.with_changes(body=[statement.with_changes(names=kept)])


def _at_least_one_space(
    whitespace: cst.BaseParenthesizableWhitespace,
) -> cst.BaseParenthesizableWhitespace:
    return whitespace if not whitespace.empty else cst.SimpleWhitespace(" ")


def _bound_name(alias: cst.ImportAlias) -> str:
    return alias.evaluated_alias or alias.evaluated_name.split(".")[0]


def propose(source: str, *, include_reviewable: bool) -> Proposal | None:
    """Return None if the source cannot be parsed."""
    tree = parse_tree(source)
    if tree is None:
        return None
    try:
        wrapper = MetadataWrapper(cst.parse_module(source))
        transformer = _Refactoring(
            can_use_bool=not _binds_bool(tree),
            include_reviewable=include_reviewable,
            unused_imports={
                (statement.lineno, alias.asname or alias.name.split(".")[0])
                for statement, alias in unused_import_aliases(tree)
            },
        )
        output = wrapper.visit(transformer).code
    except (cst.ParserSyntaxError, RecursionError):
        return None
    changes = sorted(transformer.changes, key=lambda change: (change.line, change.rule))
    return Proposal(output, changes)
