"""Behavior-preserving Python refactoring.

`transform` proposes edits on a lossless syntax tree. `verify` then has to
confirm the result from scratch, using a different parser and its own copy of
the equivalence rules. A proposal that cannot be confirmed is never shown.
"""

from dataclasses import asdict
from typing import Any

from .. import ANALYZER_VERSION
from .transform import propose
from .verify import CHECKS, verify


def refactor(source: str, mode: str) -> tuple[dict[str, Any], str | None]:
    """Return the result document and, only if it passed, the new source."""
    proposal = propose(source, include_reviewable=mode == "idiomatic")
    result: dict[str, Any] = {
        "schema_version": 1,
        "engine_version": ANALYZER_VERSION,
        "mode": mode,
        "transformations": [],
        "checks": [{"check": check, "status": "not_run"} for check in CHECKS],
    }
    if proposal is None:
        return {**result, "outcome": "unparseable"}, None
    if not proposal.changes:
        return {**result, "outcome": "no_changes"}, None

    checks = verify(source, proposal.output, include_reviewable=mode == "idiomatic")
    is_confirmed = all(status != "failed" for status in checks.values())
    result |= {
        "outcome": "proposed" if is_confirmed else "rejected_by_verification",
        "transformations": [asdict(change) for change in proposal.changes],
        "checks": [{"check": check, "status": status} for check, status in checks.items()],
    }
    return result, proposal.output if is_confirmed else None
