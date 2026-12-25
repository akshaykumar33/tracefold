"""What a language adapter extracts from source, before it becomes a report."""

from dataclasses import dataclass, field
from enum import Enum, auto


class TokenKind(Enum):
    IDENTIFIER = auto()
    LITERAL = auto()
    OTHER = auto()


@dataclass(frozen=True, slots=True)
class Token:
    text: str
    kind: TokenKind
    start_line: int
    end_line: int


@dataclass(frozen=True, slots=True)
class LineRange:
    start_line: int
    end_line: int


@dataclass(slots=True)
class FunctionMetrics:
    start_line: int
    end_line: int
    parameters: int
    cyclomatic: int = 1
    max_nesting: int = 0


@dataclass(frozen=True, slots=True)
class Finding:
    """A rule id, a place and numbers. Never source text, not even a name."""

    rule: str
    severity: str
    start_line: int
    end_line: int
    values: dict[str, float] = field(default_factory=dict)


@dataclass(slots=True)
class ParsedSource:
    tokens: list[Token]
    comment_lines: set[int]
    functions: list[FunctionMetrics] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)
    error_lines: list[int] = field(default_factory=list)
    unsupported_regions: list[LineRange] = field(default_factory=list)
    is_parsed: bool = True


def split_lines(source: str) -> list[str]:
    """Split where editors and Python's parser do; str.splitlines splits on more."""
    lines = source.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    if lines[-1] == "":
        lines.pop()
    return lines
