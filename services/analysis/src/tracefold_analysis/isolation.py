"""Runs parsers in a separate process with a deadline.

Submitted code is only ever parsed, never executed, but parsers written in C
can still hang or crash on hostile input. A child process keeps that from
taking the worker down, and it is started without the worker's credentials.
"""

import multiprocessing
import os
from collections.abc import Callable
from multiprocessing.connection import Connection
from typing import Any, Self

from .refactoring import refactor
from .report import analyze

_TASKS: dict[str, Callable[..., Any]] = {"analyze": analyze, "refactor": refactor}
_MEMORY_LIMIT_BYTES = 1024**3


class TaskTimedOut(Exception):
    pass


class TaskCrashed(Exception):
    pass


class TaskFailed(Exception):
    """The task raised. Carries the exception's type only: its message, for a
    parser error, can quote the submitted source."""


def _limit_memory() -> None:
    try:
        import resource  # noqa: PLC0415 - does not exist on Windows
    except ImportError:
        return
    limits = (_MEMORY_LIMIT_BYTES, _MEMORY_LIMIT_BYTES)
    resource.setrlimit(resource.RLIMIT_AS, limits)  # type: ignore[attr-defined,unused-ignore]


def _serve(connection: Connection) -> None:
    os.environ.clear()
    _limit_memory()
    while True:
        try:
            task, arguments = connection.recv()
        except (EOFError, KeyboardInterrupt):
            return
        try:
            connection.send((True, _TASKS[task](*arguments)))
        except Exception as error:
            connection.send((False, type(error).__name__))


class IsolatedRunner:
    """Keeps one warm child process and replaces it whenever it misbehaves."""

    def __init__(self, timeout_seconds: float) -> None:
        self._timeout = timeout_seconds
        self._context = multiprocessing.get_context("spawn")
        self._start()

    def _start(self) -> None:
        self._connection, child_end = self._context.Pipe()
        self._process = self._context.Process(target=_serve, args=(child_end,), daemon=True)
        self._process.start()
        child_end.close()

    def _stop(self) -> None:
        self._process.kill()
        self._process.join()
        self._connection.close()

    def run(self, task: str, *arguments: Any) -> Any:
        try:
            self._connection.send((task, arguments))
            if not self._connection.poll(self._timeout):
                self._restart()
                raise TaskTimedOut
            succeeded, value = self._connection.recv()
        except (EOFError, OSError) as error:
            self._restart()
            raise TaskCrashed from error
        if not succeeded:
            raise TaskFailed(value)
        return value

    def _restart(self) -> None:
        self._stop()
        self._start()

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_exception: object) -> None:
        self._stop()
