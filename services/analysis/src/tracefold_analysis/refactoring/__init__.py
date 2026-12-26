"""Behavior-preserving Python refactoring.

`transform` proposes edits on a lossless syntax tree. `verify` then has to
confirm the result from scratch, using a different parser and its own copy of
the equivalence rules. A proposal that cannot be confirmed is never shown.
"""

from dataclasses import asdict
from typing import Any

from .. import ANALYZER_VERSION
from .suggest import Assistance, apply_suggestions
from .transform import Proposal, propose
from .verify import CHECKS, verify


def refactor(
    source: str, mode: str, assistance: Assistance | None = None
) -> tuple[dict[str, Any], str | None]:
    """Return the result document and, only if it passed, the new source.

    Suggestions from a language model are tried first. If there are none, or the
    checks do not confirm them, the rules are used alone.
    """
    include_reviewable = mode != "minimal"
    proposal = propose(source, include_reviewable=include_reviewable)
    result: dict[str, Any] = {
        "schema_version": 1,
        "engine_version": ANALYZER_VERSION,
        "mode": mode,
        "transformations": [],
        "checks": [{"check": check, "status": "not_run"} for check in CHECKS],
    }
    if assistance is not None:
        status = "unavailable" if assistance.functions is None else "nothing_to_add"
        result["assistance"] = {"status": status, "model": assistance.model}
    if proposal is None:
        return {**result, "outcome": "unparseable"}, None

    if assistance is not None and assistance.functions is not None:
        assisted = apply_suggestions(source, proposal, assistance.functions)
        checks = _confirm(source, assisted) if assisted else None
        if assisted:
            result["assistance"]["status"] = "applied" if checks else "withheld"
        if assisted and checks:
            return {**result, **_proposed(assisted, checks)}, assisted.output

    if not proposal.changes:
        return {**result, "outcome": "no_changes"}, None

    checks = verify(source, proposal.output, include_reviewable=include_reviewable)
    is_confirmed = all(status != "failed" for status in checks.values())
    result |= _proposed(proposal, checks)
    if not is_confirmed:
        return {**result, "outcome": "rejected_by_verification"}, None
    return result, proposal.output


def _confirm(source: str, proposal: Proposal) -> dict[str, str] | None:
    checks = verify(source, proposal.output, include_reviewable=True, include_names=True)
    return None if "failed" in checks.values() else checks


def _proposed(proposal: Proposal, checks: dict[str, str]) -> dict[str, Any]:
    return {
        "outcome": "proposed",
        "transformations": [asdict(change) for change in proposal.changes],
        "checks": [{"check": check, "status": status} for check, status in checks.items()],
    }
