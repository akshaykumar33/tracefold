"""Measurements that need only a token stream, shared by every language."""

import math
import re
from collections import Counter
from collections.abc import Sequence
from itertools import pairwise
from typing import Any

from .model import LineRange, Token, TokenKind

# Short repeats (imports, simple getters) are normal, so a clone has to be
# substantial in both tokens and lines before it is worth reporting.
CLONE_MIN_TOKENS = 40
CLONE_MIN_LINES = 5

_CONVENTIONS = (
    ("lower_case", re.compile(r"[a-z][a-z0-9]*")),
    ("snake_case", re.compile(r"[a-z][a-z0-9]*(_[a-z0-9]+)+")),
    ("camel_case", re.compile(r"[a-z][a-z0-9]*([A-Z][A-Za-z0-9]*)+")),
    ("upper_case", re.compile(r"[A-Z][A-Z0-9]*(_[A-Z0-9]+)*")),
    ("pascal_case", re.compile(r"([A-Z][a-z0-9]*)+")),
)


def token_statistics(tokens: Sequence[Token]) -> dict[str, float]:
    counts = Counter(token.text for token in tokens)
    total = len(tokens)
    entropy = -sum(n / total * math.log2(n / total) for n in counts.values())
    return {"total": total, "distinct": len(counts), "entropy_bits": round(max(entropy, 0.0), 3)}


def naming_convention(name: str) -> str:
    bare = name.strip("_$")
    for convention, pattern in _CONVENTIONS:
        if pattern.fullmatch(bare):
            return convention
    return "other"


def identifier_statistics(tokens: Sequence[Token]) -> dict[str, float]:
    names = {token.text for token in tokens if token.kind is TokenKind.IDENTIFIER}
    conventions = Counter(naming_convention(name) for name in names)
    mean_length = sum(map(len, names)) / len(names) if names else 0.0
    return {
        "distinct": len(names),
        "mean_length": round(mean_length, 2),
        **{convention: conventions[convention] for convention, _ in _CONVENTIONS},
        "other": conventions["other"],
    }


def find_clones(tokens: Sequence[Token]) -> list[tuple[LineRange, LineRange]]:
    """Find maximal runs of tokens that repeat an earlier, non-overlapping run."""
    texts = [token.text for token in tokens]
    first_seen: dict[tuple[str, ...], int] = {}
    clones: list[tuple[LineRange, LineRange]] = []
    position = 0
    while position + CLONE_MIN_TOKENS <= len(texts):
        window = tuple(texts[position : position + CLONE_MIN_TOKENS])
        origin = first_seen.setdefault(window, position)
        length = CLONE_MIN_TOKENS
        if origin + length > position:
            position += 1
            continue
        while (
            position + length < len(texts)
            and origin + length < position
            and texts[origin + length] == texts[position + length]
        ):
            length += 1
        original, repeat = (
            LineRange(tokens[start].start_line, tokens[start + length - 1].end_line)
            for start in (origin, position)
        )
        if repeat.end_line - repeat.start_line + 1 >= CLONE_MIN_LINES:
            clones.append((original, repeat))
        position += length
    return clones


def lines_in(ranges: Sequence[LineRange]) -> set[int]:
    return {line for r in ranges for line in range(r.start_line, r.end_line + 1)}


def merge_ranges(lines: set[int]) -> list[LineRange]:
    """Collapse line numbers into the fewest consecutive ranges."""
    if not lines:
        return []
    ordered = sorted(lines)
    breaks = [(a, b) for a, b in pairwise(ordered) if b != a + 1]
    starts = [ordered[0], *(b for _, b in breaks)]
    ends = [*(a for a, _ in breaks), ordered[-1]]
    return [LineRange(start, end) for start, end in zip(starts, ends, strict=True)]


def as_dict(line_range: LineRange) -> dict[str, Any]:
    return {"start_line": line_range.start_line, "end_line": line_range.end_line}
