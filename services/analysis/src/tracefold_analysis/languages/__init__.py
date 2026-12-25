"""The language registry. Adding a language means adding one adapter here."""

from collections.abc import Callable

from ..model import ParsedSource
from .ecmascript import EcmaScriptParser
from .python import parse_python

type Parser = Callable[[str], ParsedSource]

PARSERS: dict[str, Parser] = {
    "python": parse_python,
    "javascript": EcmaScriptParser("javascript"),
    "jsx": EcmaScriptParser("javascript"),
    "typescript": EcmaScriptParser("typescript"),
    "tsx": EcmaScriptParser("tsx"),
}
