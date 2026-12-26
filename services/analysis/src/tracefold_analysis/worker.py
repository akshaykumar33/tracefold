"""The worker process: claim a job, run it in isolation, store the result."""

import json
import logging
import signal
import sys
import threading
import time
from datetime import UTC, datetime
from typing import Any

import anthropic
import openai
import psycopg

from .assist import Assistant, ask_anthropic, ask_openai
from .crypto import SourceCipher
from .isolation import IsolatedRunner, TaskCrashed, TaskTimedOut
from .queue import Job, JobQueue, Work
from .refactoring.suggest import Assistance
from .settings import Settings

logger = logging.getLogger("tracefold.worker")

RECONNECT_SECONDS = 2


class JsonFormatter(logging.Formatter):
    """One JSON object per line.

    Exceptions are reduced to their type. Tracebacks and messages are left out
    because parser and database errors can quote customer source.
    """

    def format(self, record: logging.LogRecord) -> str:
        entry = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(),
            "level": record.levelname.lower(),
            "event": record.getMessage(),
            **getattr(record, "fields", {}),
        }
        if record.exc_info and record.exc_info[0]:
            entry["error_type"] = record.exc_info[0].__name__
        return json.dumps(entry, default=str)


def _log(level: int, event: str, *, exc_info: bool = False, **fields: Any) -> None:
    logger.log(level, event, extra={"fields": fields}, exc_info=exc_info)


def _execute(
    queue: JobQueue, runner: IsolatedRunner, job: Job, work: Work, assistant: Assistant | None
) -> bool:
    if job.kind == "analysis":
        report = runner.run("analyze", work.language, work.source, work.declaration)
        return queue.complete_analysis(job, report)
    assistance = None
    if work.mode == "assisted":
        assistance = assistant.suggest(work.source) if assistant else Assistance()
    result, output = runner.run("refactor", work.source, work.mode, assistance)
    return queue.complete_refactoring(job, result, output)


def process(
    queue: JobQueue, runner: IsolatedRunner, job: Job, assistant: Assistant | None = None
) -> str:
    """Run one job and return how it ended."""
    try:
        work = queue.load(job)
        if work is None:
            queue.fail(job, "source_unavailable")
            return "source_unavailable"
        return "succeeded" if _execute(queue, runner, job, work, assistant) else "discarded"
    except TaskTimedOut:
        # The same input would time out again, so retrying only wastes a slot.
        queue.fail(job, "timed_out")
        return "timed_out"
    except TaskCrashed:
        queue.retry(job, "analyzer_crashed")
        return "analyzer_crashed"
    except psycopg.OperationalError:
        raise  # The connection is gone; the caller reconnects.
    except Exception:
        # One bad job must not stop the queue. This covers a parser bug, source
        # encrypted with another key, and a result the database refuses.
        _log(logging.ERROR, "job_error", exc_info=True, job_id=job.id)
        queue.fail(job, "internal_error")
        return "internal_error"


def _drain(
    queue: JobQueue,
    runner: IsolatedRunner,
    assistant: Assistant | None,
    settings: Settings,
    stop: threading.Event,
) -> None:
    next_maintenance = 0.0
    while not stop.is_set():
        if time.monotonic() >= next_maintenance:
            counts = queue.run_maintenance()
            if any(counts.values()):
                _log(logging.INFO, "maintenance", counts=counts)
            next_maintenance = time.monotonic() + settings.maintenance_interval_seconds
        job = queue.claim()
        if job is None:
            stop.wait(settings.poll_interval_seconds)
            continue
        started = time.monotonic()
        outcome = process(queue, runner, job, assistant)
        _log(
            logging.INFO,
            "job_finished",
            job_id=job.id,
            kind=job.kind,
            attempt=job.attempt,
            outcome=outcome,
            duration_ms=round((time.monotonic() - started) * 1000),
        )


def _assistant(settings: Settings) -> Assistant | None:
    model = settings.ai_assist_model
    if settings.ai_assist_provider == "openai" and settings.openai_api_key:
        key = settings.openai_api_key.get_secret_value()
        return Assistant(ask_openai(openai.OpenAI(api_key=key), model or "gpt-6.2-sol"))
    if settings.ai_assist_provider == "anthropic" and settings.anthropic_api_key:
        key = settings.anthropic_api_key.get_secret_value()
        client = anthropic.Anthropic(api_key=key)
        return Assistant(ask_anthropic(client, model or "claude-opus-5-6"))
    return None


def run(settings: Settings, stop: threading.Event) -> None:
    assistant = _assistant(settings)
    cipher = SourceCipher(
        settings.source_encryption_key.get_secret_value(), settings.source_encryption_key_id
    )
    with IsolatedRunner(settings.job_timeout_seconds) as runner:
        while not stop.is_set():
            try:
                with psycopg.connect(
                    settings.database_worker_url.get_secret_value(),
                    autocommit=True,
                    connect_timeout=5,
                ) as connection:
                    _log(logging.INFO, "worker_connected")
                    _drain(JobQueue(connection, cipher), runner, assistant, settings, stop)
            except psycopg.OperationalError:
                # A job in progress keeps its lease and is requeued on expiry.
                _log(logging.WARNING, "database_unavailable", exc_info=True)
                stop.wait(RECONNECT_SECONDS)


def main() -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    logging.basicConfig(level=logging.INFO, handlers=[handler])
    stop = threading.Event()
    for name in (signal.SIGINT, signal.SIGTERM):
        signal.signal(name, lambda *_: stop.set())
    run(Settings(), stop)  # type: ignore[call-arg]  # filled from the environment


if __name__ == "__main__":
    main()
