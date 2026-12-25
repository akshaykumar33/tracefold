import multiprocessing
import os
import time
from collections.abc import Iterator

import pytest

from tracefold_analysis import isolation
from tracefold_analysis.isolation import IsolatedRunner, TaskCrashed, TaskFailed, TaskTimedOut


def misbehave(how: str) -> object:
    if how == "hang":
        time.sleep(60)
    if how == "crash":
        os._exit(1)
    if how == "raise":
        raise ValueError("secret source text")
    return dict(os.environ)


def serve_with_misbehavior(connection: "multiprocessing.connection.Connection") -> None:
    isolation._TASKS["misbehave"] = misbehave
    isolation._serve(connection)


@pytest.fixture
def runner(monkeypatch: pytest.MonkeyPatch) -> Iterator[IsolatedRunner]:
    monkeypatch.setenv("DATABASE_WORKER_URL", "postgres://secret")
    serve = serve_with_misbehavior
    context = multiprocessing.get_context("spawn")

    class TestRunner(IsolatedRunner):
        def _start(self) -> None:
            self._connection, child_end = context.Pipe()
            self._process = context.Process(target=serve, args=(child_end,), daemon=True)
            self._process.start()
            child_end.close()

    with TestRunner(timeout_seconds=5) as instance:
        yield instance


def test_recovers_after_a_hang_a_crash_and_an_error(runner: IsolatedRunner) -> None:
    # Also proves the child cannot see the worker's credentials.
    assert "DATABASE_WORKER_URL" not in runner.run("misbehave", "report environment")

    with pytest.raises(TaskFailed) as failure:
        runner.run("misbehave", "raise")
    assert str(failure.value) == "ValueError"

    with pytest.raises(TaskCrashed):
        runner.run("misbehave", "crash")

    runner._timeout = 0.2
    with pytest.raises(TaskTimedOut):
        runner.run("misbehave", "hang")

    runner._timeout = 5
    report = runner.run("analyze", "python", "x = 1", {"kind": "unknown"})
    assert report["lines"]["code"] == 1
