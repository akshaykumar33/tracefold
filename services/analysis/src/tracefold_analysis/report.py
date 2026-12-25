"""Turns a parsed source file into the versioned report the API returns."""

from collections.abc import Iterator
from dataclasses import asdict
from typing import Any

from . import ANALYZER_VERSION
from .languages import PARSERS
from .lexical import (
    as_dict,
    find_clones,
    identifier_statistics,
    lines_in,
    merge_ranges,
    token_statistics,
)
from .model import Finding, FunctionMetrics, LineRange, ParsedSource, split_lines

MAX_COMPLEXITY = 10
MAX_NESTING = 4
MAX_FUNCTION_LINES = 60
MAX_PARAMETERS = 6
# A pathological file could otherwise produce a report far larger than itself.
MAX_FINDINGS = 500


def _function_findings(function: FunctionMetrics, code_lines: int) -> Iterator[Finding]:
    limits = (
        ("high-complexity", "cyclomatic", function.cyclomatic, MAX_COMPLEXITY),
        ("deep-nesting", "nesting", function.max_nesting, MAX_NESTING),
        ("long-function", "code_lines", code_lines, MAX_FUNCTION_LINES),
        ("many-parameters", "parameters", function.parameters, MAX_PARAMETERS),
    )
    for rule, name, value, limit in limits:
        if value > limit:
            span = (function.start_line, function.end_line)
            yield Finding(rule, "warning", *span, {name: value, "limit": limit})


def _contribution(declaration: dict[str, Any], non_blank: set[int]) -> dict[str, Any]:
    """Count what the submitter declared. Undeclared lines stay unknown.

    Declaring some lines as AI-assisted says nothing about the others, so only
    an explicit "no AI" declaration produces human-declared lines.
    """
    declared_ai: set[int] = set()
    declared_human: set[int] = set()
    if declaration["kind"] == "ranges":
        ranges = [LineRange(r["start_line"], r["end_line"]) for r in declaration["ranges"]]
        last = max(non_blank, default=0)
        clipped = [LineRange(r.start_line, min(r.end_line, last)) for r in ranges]
        declared_ai = lines_in(clipped) & non_blank
    elif declaration["kind"] == "no_ai":
        declared_human = non_blank
    return {
        "basis_lines": len(non_blank),
        "declared_ai_lines": len(declared_ai),
        "declared_human_lines": len(declared_human),
        "unknown_lines": len(non_blank) - len(declared_ai) - len(declared_human),
        "recorded": {"status": "no_provenance_source"},
    }


def _structure(parsed: ParsedSource, code: set[int]) -> tuple[dict[str, Any], list[Finding]]:
    findings = list(parsed.findings)
    functions = []
    for function in parsed.functions:
        span = range(function.start_line, function.end_line + 1)
        code_lines = sum(line in code for line in span)
        functions.append({**asdict(function), "code_lines": code_lines})
        findings.extend(_function_findings(function, code_lines))

    clones = find_clones(parsed.tokens)
    findings.extend(
        Finding(
            "duplicate-block",
            "warning",
            repeat.start_line,
            repeat.end_line,
            {"first_line": original.start_line},
        )
        for original, repeat in clones
    )
    structure = {
        "functions": functions,
        "tokens": token_statistics(parsed.tokens),
        "identifiers": identifier_statistics(parsed.tokens),
        "duplication": {
            "duplicated_lines": len(lines_in([repeat for _, repeat in clones]) & code),
            "blocks": [{"first": as_dict(a), "second": as_dict(b)} for a, b in clones],
        },
    }
    return structure, findings


def analyze(language: str, source: str, declaration: dict[str, Any]) -> dict[str, Any]:
    parsed = PARSERS[language](source)
    lines = split_lines(source)
    non_blank = {number for number, text in enumerate(lines, 1) if text.strip()}
    if parsed.is_parsed:
        code = lines_in([LineRange(t.start_line, t.end_line) for t in parsed.tokens]) & non_blank
    else:
        code = non_blank - parsed.comment_lines
    comments = (parsed.comment_lines & non_blank) - code
    unsupported = lines_in(parsed.unsupported_regions)

    structure, findings = _structure(parsed, code) if parsed.is_parsed else (None, [])
    findings.sort(key=lambda finding: (finding.start_line, finding.rule))
    return {
        "schema_version": 1,
        "analyzer_version": ANALYZER_VERSION,
        "language": language,
        "syntax": {
            "status": "invalid" if parsed.error_lines else "valid",
            "error_lines": parsed.error_lines[:MAX_FINDINGS],
        },
        "coverage": {
            "total_lines": len(lines),
            "evaluated_lines": len(lines) - len(unsupported),
            "unsupported_regions": [as_dict(r) for r in merge_ranges(unsupported)],
        },
        "lines": {
            "total": len(lines),
            "code": len(non_blank) - len(comments),
            "comment": len(comments),
            "blank": len(lines) - len(non_blank),
        },
        # No model has passed its release thresholds, so there is no score to
        # give. Do not derive one from the other measurements in this report.
        "detection": {"status": "model_unavailable", "reason": "no_validated_model"},
        "contribution": _contribution(declaration, non_blank),
        "structure": structure,
        "findings_total": len(findings),
        "findings": [asdict(finding) for finding in findings[:MAX_FINDINGS]],
    }
