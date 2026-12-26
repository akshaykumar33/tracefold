import base64
import json
import logging
from collections.abc import Callable
from typing import Any
from uuid import UUID, uuid4

import psycopg
import pytest
from cryptography.exceptions import InvalidTag
from psycopg.types.json import Jsonb
from pydantic import ValidationError

from tracefold_analysis.assist import CONNECT_TIMEOUT_SECONDS, TIMEOUT_SECONDS
from tracefold_analysis.crypto import SourceCipher
from tracefold_analysis.isolation import _TASKS, TaskCrashed, TaskTimedOut
from tracefold_analysis.queue import LEASE_SECONDS, Job, JobQueue
from tracefold_analysis.refactoring.suggest import Assistance, FunctionSuggestion
from tracefold_analysis.settings import Settings
from tracefold_analysis.worker import JsonFormatter, process

CIPHER = SourceCipher(bytes(32), "test")
SOURCE = "def f(a, b):\n    pass\n    return not a in b\n"

type Connection = psycopg.Connection[Any]


class InlineRunner:
    """Runs tasks in this process. Isolation has tests of its own."""

    def __init__(self, before: Callable[[], object] = lambda: None) -> None:
        self._before = before

    def run(self, task: str, *arguments: Any) -> Any:
        self._before()
        return _TASKS[task](*arguments)


class Submission:
    def __init__(
        self,
        owner: Connection,
        kind: str = "analysis",
        source: str = SOURCE,
        mode: str = "minimal",
    ) -> None:
        self.owner = owner
        self.workspace, self.artifact, self.analysis, analysis_job = (uuid4() for _ in range(4))
        self.job = analysis_job
        nonce, ciphertext = CIPHER.encrypt(source, self.workspace, self.artifact)
        owner.execute("INSERT INTO workspaces (id, kind) VALUES (%s, 'guest')", (self.workspace,))
        owner.execute(
            "INSERT INTO source_artifacts (id, workspace_id, key_id, nonce, ciphertext, expires_at)"
            " VALUES (%s, %s, 'test', %s, %s, now() + interval '1 hour')",
            (self.artifact, self.workspace, nonce, ciphertext),
        )
        self._insert_job(analysis_job, "analysis")
        owner.execute(
            "INSERT INTO analyses (id, workspace_id, job_id, source_artifact_id, language,"
            " declaration) VALUES (%s, %s, %s, %s, 'python', %s)",
            (self.analysis, self.workspace, analysis_job, self.artifact, Jsonb({"kind": "no_ai"})),
        )
        if kind == "refactoring":
            owner.execute(
                "UPDATE jobs SET status = 'CANCELLED', finished_at = now() WHERE id = %s",
                (analysis_job,),
            )
            self.job = uuid4()
            self._insert_job(self.job, "refactoring")
            owner.execute(
                "INSERT INTO refactorings (id, workspace_id, analysis_id, job_id, mode)"
                " VALUES (%s, %s, %s, %s, %s)",
                (uuid4(), self.workspace, self.analysis, self.job, mode),
            )

    def _insert_job(self, job_id: UUID, kind: str) -> None:
        self.owner.execute(
            "INSERT INTO jobs (id, workspace_id, kind, source_artifact_id, expires_at)"
            " VALUES (%s, %s, %s, %s, now() + interval '1 hour')",
            (job_id, self.workspace, kind, self.artifact),
        )

    def erase(self) -> None:
        self.owner.execute(
            "UPDATE jobs SET status = 'CANCELLED', finished_at = now(), lease_token = NULL,"
            " lease_expires_at = NULL WHERE id = %s",
            (self.job,),
        )
        self.owner.execute(
            "UPDATE source_artifacts SET ciphertext = NULL, nonce = NULL, erased_at = now(),"
            " erased_reason = 'user' WHERE id = %s OR parent_id = %s",
            (self.artifact, self.artifact),
        )

    def value(self, query: str, *parameters: object) -> Any:
        row = self.owner.execute(query, parameters).fetchone()
        return row[0] if row else None

    @property
    def status(self) -> tuple[str, str | None]:
        row = self.owner.execute("SELECT status, error FROM jobs WHERE id = %s", (self.job,))
        result = row.fetchone()
        assert result
        return result[0], result[1]

    @property
    def report(self) -> Any:
        return self.value("SELECT report FROM analyses WHERE id = %s", self.analysis)

    @property
    def refactoring(self) -> Any:
        return self.value("SELECT result FROM refactorings WHERE job_id = %s", self.job)

    @property
    def output_count(self) -> int:
        query = "SELECT count(*) FROM source_artifacts WHERE parent_id = %s"
        return int(self.value(query, self.artifact))


@pytest.fixture
def queue(worker_connection: Connection) -> JobQueue:
    return JobQueue(worker_connection, CIPHER)


def claim(queue: JobQueue) -> Job:
    job = queue.claim()
    assert job
    return job


def run_next(queue: JobQueue, before: Callable[[], object] = lambda: None) -> str:
    return process(queue, InlineRunner(before), claim(queue))  # type: ignore[arg-type]


def test_stores_a_report(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner)
    assert run_next(queue) == "succeeded"
    assert submission.status == ("SUCCEEDED", None)
    assert submission.report["contribution"]["declared_human_lines"] == 3
    assert queue.claim() is None


def test_stores_refactored_output_encrypted(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner, "refactoring")
    assert run_next(queue) == "succeeded"
    row = owner.execute(
        "SELECT id, nonce, ciphertext, expires_at = (SELECT expires_at FROM source_artifacts"
        " WHERE id = %s) FROM source_artifacts WHERE parent_id = %s",
        (submission.artifact, submission.artifact),
    ).fetchone()
    assert row
    artifact_id, nonce, ciphertext, shares_expiry = row
    assert b"return" not in ciphertext
    assert shares_expiry
    output = CIPHER.decrypt(nonce, ciphertext, submission.workspace, artifact_id)
    assert output == "def f(a, b):\n    return a not in b\n"


class FakeAssistant:
    """Records what would have been sent."""

    def __init__(self) -> None:
        self.sent: list[str] = []

    def suggest(self, source: str) -> Assistance:
        self.sent.append(source)
        return Assistance("claude-test", (FunctionSuggestion(1, "Look for a in b."),))


@pytest.mark.parametrize("mode", ["minimal", "idiomatic"])
def test_source_is_sent_only_in_assisted_mode(
    owner: Connection, queue: JobQueue, mode: str
) -> None:
    submission = Submission(owner, "refactoring", mode=mode)
    assistant = FakeAssistant()
    process(queue, InlineRunner(), claim(queue), assistant)  # type: ignore[arg-type]
    assert assistant.sent == []
    assert "assistance" not in submission.refactoring


def test_assisted_mode_uses_the_suggestions(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner, "refactoring", mode="assisted")
    assistant = FakeAssistant()
    process(queue, InlineRunner(), claim(queue), assistant)  # type: ignore[arg-type]
    assert assistant.sent == [SOURCE]
    assert submission.refactoring["assistance"] == {"status": "applied", "model": "claude-test"}


def test_assisted_mode_without_a_provider_uses_the_rules(
    owner: Connection, queue: JobQueue
) -> None:
    submission = Submission(owner, "refactoring", mode="assisted")
    assert run_next(queue) == "succeeded"
    assert submission.refactoring["assistance"] == {"status": "unavailable", "model": None}
    assert submission.refactoring["outcome"] == "proposed"


def test_a_job_that_waits_for_the_provider_still_ends_within_its_lease() -> None:
    slowest = (
        CONNECT_TIMEOUT_SECONDS
        + TIMEOUT_SECONDS
        + Settings.model_fields["job_timeout_seconds"].default
    )
    assert slowest < LEASE_SECONDS


def test_two_workers_never_claim_the_same_job(owner: Connection, queue: JobQueue) -> None:
    Submission(owner)
    with owner.transaction():
        owner.execute("SELECT 1 FROM jobs FOR UPDATE")
        assert queue.claim() is None  # skips a row another worker is claiming
    assert claim(queue)
    assert queue.claim() is None


def test_worker_that_lost_its_lease_cannot_write(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner)
    stale = claim(queue)
    owner.execute("UPDATE jobs SET lease_expires_at = now() - interval '1 second'")
    assert queue.run_maintenance()["recovered_jobs"] == 1
    owner.execute("UPDATE jobs SET available_at = now()")
    current = claim(queue)

    assert queue.complete_analysis(stale, {"from": "stale"}) is False
    assert queue.fail(stale, "internal_error") is False
    assert queue.complete_analysis(current, {"from": "current"}) is True
    assert submission.report == {"from": "current"}


@pytest.mark.parametrize("kind", ["analysis", "refactoring"])
def test_erasing_source_mid_job_discards_the_result(
    owner: Connection, queue: JobQueue, kind: str
) -> None:
    submission = Submission(owner, kind)
    assert run_next(queue, before=submission.erase) == "discarded"
    assert submission.status == ("CANCELLED", None)
    assert submission.report is None
    assert submission.output_count == 0


def test_expired_source_is_not_processed(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner)
    owner.execute("UPDATE source_artifacts SET expires_at = now()")
    assert run_next(queue) == "source_unavailable"
    assert submission.status == ("FAILED", "source_unavailable")


def _raise(error: Exception) -> Callable[[], object]:
    def raiser() -> object:
        raise error

    return raiser


def test_timeout_is_final(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner)
    assert run_next(queue, _raise(TaskTimedOut())) == "timed_out"
    assert submission.status == ("FAILED", "timed_out")


def test_crash_is_retried_with_backoff_then_fails(owner: Connection, queue: JobQueue) -> None:
    submission = Submission(owner)
    for _ in range(2):
        assert run_next(queue, _raise(TaskCrashed())) == "analyzer_crashed"
        assert submission.status == ("QUEUED", None)
        assert queue.claim() is None  # still backing off
        owner.execute("UPDATE jobs SET available_at = now()")
    run_next(queue, _raise(TaskCrashed()))
    assert submission.status == ("FAILED", "analyzer_crashed")


def test_unexpected_error_fails_one_job_without_logging_source(
    owner: Connection, queue: JobQueue, caplog: pytest.LogCaptureFixture
) -> None:
    submission = Submission(owner)
    assert run_next(queue, _raise(RuntimeError("canary source"))) == "internal_error"
    assert submission.status == ("FAILED", "internal_error")
    lines = [JsonFormatter().format(record) for record in caplog.records]
    assert [json.loads(line)["error_type"] for line in lines] == ["RuntimeError"]
    assert "canary" not in "".join(lines)


class TestEncryption:
    def test_ciphertext_is_bound_to_its_row(self) -> None:
        workspace, artifact = uuid4(), uuid4()
        nonce, ciphertext = CIPHER.encrypt("x", workspace, artifact)
        assert CIPHER.decrypt(nonce, ciphertext, workspace, artifact) == "x"
        with pytest.raises(InvalidTag):
            CIPHER.decrypt(nonce, ciphertext, uuid4(), artifact)

    def test_reads_what_the_web_server_writes(self) -> None:
        # The same vector is asserted in apps/web/src/server/crypto.test.ts.
        ciphertext = CIPHER._aead.encrypt(
            bytes(12),
            "print('héllo')".encode(),
            b"00000000-0000-4000-8000-000000000001:00000000-0000-4000-8000-000000000002",
        )
        assert base64.b64encode(ciphertext).decode() == VECTOR


VECTOR = "vtUpUzlITAbE56m/1dS0gDQuUg2ZwqbqZVHQ+JmYHQ=="


@pytest.mark.parametrize("key", ["", "not base64!", base64.b64encode(bytes(16)).decode()])
def test_refuses_to_start_with_a_weak_key(key: str) -> None:
    with pytest.raises(ValidationError) as failure:
        Settings(
            database_worker_url="postgres://x",  # type: ignore[arg-type]
            source_encryption_key=key,  # type: ignore[arg-type]
            source_encryption_key_id="k",
        )
    assert "32 bytes" in str(failure.value)


@pytest.mark.parametrize("provider", ["openai", "anthropic"])
def test_assistance_needs_the_key_of_its_provider(provider: str) -> None:
    key = base64.b64encode(bytes(32)).decode()
    other = "anthropic_api_key" if provider == "openai" else "openai_api_key"
    with pytest.raises(ValidationError, match=f"{provider.upper()}_API_KEY"):
        Settings(
            database_worker_url="postgres://x",  # type: ignore[arg-type]
            source_encryption_key=key,  # type: ignore[arg-type]
            source_encryption_key_id="k",
            ai_assist_provider=provider,  # type: ignore[arg-type]
            **{f"{provider}_api_key": None, other: "k"},  # type: ignore[arg-type]
        )


def test_queue_requires_autocommit(worker_connection: Connection) -> None:
    worker_connection.autocommit = False
    with pytest.raises(ValueError, match="autocommit"):
        JobQueue(worker_connection, CIPHER)


logging.getLogger("tracefold.worker").setLevel(logging.INFO)
