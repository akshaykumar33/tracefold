"""JavaScript and TypeScript adapter, built on tree-sitter grammars."""

from collections.abc import Iterator

import tree_sitter_javascript
import tree_sitter_typescript
from tree_sitter import Language, Node, Parser

from ..model import Finding, FunctionMetrics, LineRange, ParsedSource, Token, TokenKind

_GRAMMARS = {
    "javascript": tree_sitter_javascript.language,
    "typescript": tree_sitter_typescript.language_typescript,
    "tsx": tree_sitter_typescript.language_tsx,
}

_FUNCTIONS = {
    "function_declaration",
    "function_expression",
    "arrow_function",
    "method_definition",
    "generator_function",
    "generator_function_declaration",
}
_BRANCHES = {
    "if_statement",
    "for_statement",
    "for_in_statement",
    "while_statement",
    "do_statement",
    "catch_clause",
    "ternary_expression",
    "switch_case",
}
_NESTING = {
    "if_statement",
    "for_statement",
    "for_in_statement",
    "while_statement",
    "do_statement",
    "try_statement",
    "switch_statement",
}
_SHORT_CIRCUIT = {"&&", "||", "??"}
_IDENTIFIERS = {
    "identifier",
    "property_identifier",
    "private_property_identifier",
    "shorthand_property_identifier",
    "shorthand_property_identifier_pattern",
    "type_identifier",
}
_LITERALS = {"number", "string", "template_string", "regex", "jsx_text"}
_COMMENTS = {"comment", "html_comment"}
_EXITS = {"return_statement", "throw_statement", "break_statement", "continue_statement"}
# Hoisted, so these still have an effect after a return.
_HOISTED = {
    "function_declaration",
    "generator_function_declaration",
    "variable_declaration",
    "interface_declaration",
    "type_alias_declaration",
}


def _span(node: Node) -> tuple[int, int]:
    return node.start_point.row + 1, node.end_point.row + 1


def _operator(node: Node) -> str:
    operator = node.child_by_field_name("operator")
    return operator.type if operator else ""


def _is_else_if(node: Node) -> bool:
    return (
        node.type == "if_statement"
        and node.parent is not None
        and node.parent.type == "else_clause"
    )


def _decision_points(node: Node) -> int:
    if node.type == "binary_expression":
        return int(_operator(node) in _SHORT_CIRCUIT)
    return int(node.type in _BRANCHES)


def _parameter_count(node: Node) -> int:
    if node.child_by_field_name("parameter"):
        return 1
    parameters = node.child_by_field_name("parameters")
    if parameters is None:
        return 0
    return sum(child.type not in _COMMENTS for child in parameters.named_children)


def _unreachable(block: Node) -> Iterator[Finding]:
    statements = [child for child in block.named_children if child.type not in _COMMENTS]
    if block.type == "switch_case":
        value = block.child_by_field_name("value")
        statements = [child for child in statements if child != value]
    for index, statement in enumerate(statements):
        if statement.type in _EXITS:
            dead = [child for child in statements[index + 1 :] if child.type not in _HOISTED]
            if dead:
                yield Finding("unreachable-code", "warning", _span(dead[0])[0], _span(dead[-1])[1])
            return


def _compares_null(node: Node) -> bool:
    """`x == null` is the accepted idiom for "null or undefined"."""
    sides = (node.child_by_field_name("left"), node.child_by_field_name("right"))
    return any(side is not None and side.type in {"null", "undefined"} for side in sides)


def _find_issues(node: Node) -> Iterator[Finding]:
    match node.type:
        case "statement_block" | "program" | "switch_case":
            yield from _unreachable(node)
        case "catch_clause":
            body = node.child_by_field_name("body")
            # A comment in the block counts as an explanation.
            if body is not None and body.named_child_count == 0:
                yield Finding("swallowed-exception", "warning", *_span(node))
        case "binary_expression":
            if _operator(node) in {"==", "!="} and not _compares_null(node):
                yield Finding("loose-equality", "warning", *_span(node))
        case "variable_declaration":
            yield Finding("var-declaration", "info", *_span(node))
        case "debugger_statement":
            yield Finding("debugger-statement", "warning", *_span(node))
        case "ternary_expression":
            if any(child.type == "ternary_expression" for child in node.named_children):
                yield Finding("nested-ternary", "info", *_span(node))


def _token(node: Node) -> Token | None:
    is_leaf = node.child_count == 0 or node.type in _LITERALS
    if not is_leaf or not node.text or not node.text.strip():
        return None
    kind = TokenKind.OTHER
    if node.type in _IDENTIFIERS:
        kind = TokenKind.IDENTIFIER
    elif node.type in _LITERALS:
        kind = TokenKind.LITERAL
    return Token(node.text.decode(), kind, *_span(node))


class EcmaScriptParser:
    def __init__(self, grammar: str) -> None:
        self._language = Language(_GRAMMARS[grammar]())

    def __call__(self, source: str) -> ParsedSource:
        # tree-sitter counts only "\n" as a line break.
        text = source.replace("\r\n", "\n").replace("\r", "\n")
        root = Parser(self._language).parse(text.encode()).root_node
        parsed = ParsedSource(tokens=[], comment_lines=set())
        stack: list[tuple[Node, FunctionMetrics | None, int]] = [(root, None, 0)]
        while stack:
            node, owner, depth = stack.pop()
            if node.type in _COMMENTS:
                start, end = _span(node)
                parsed.comment_lines.update(range(start, end + 1))
                continue
            if node.is_error or node.is_missing:
                parsed.error_lines.append(_span(node)[0])
                parsed.unsupported_regions.append(LineRange(*_span(node)))
            if owner:
                owner.cyclomatic += _decision_points(node)
            if node.type in _FUNCTIONS:
                owner = FunctionMetrics(*_span(node), _parameter_count(node))
                parsed.functions.append(owner)
                depth = 0
            elif node.type in _NESTING and not _is_else_if(node):
                depth += 1
                if owner:
                    owner.max_nesting = max(owner.max_nesting, depth)
            parsed.findings.extend(_find_issues(node))
            token = _token(node)
            if token:
                parsed.tokens.append(token)
            else:
                stack.extend((child, owner, depth) for child in reversed(node.children))
        parsed.error_lines = sorted(set(parsed.error_lines))
        return parsed
