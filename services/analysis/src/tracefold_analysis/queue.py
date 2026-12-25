"""PostgreSQL as the job queue.

Claiming uses SKIP LOCKED, so any number of workers can share the table. Every
claim gets a new lease token, and results are only written while the row still
holds it: a worker that stalled past its lease cannot overwrite newer work.
"""

from dataclasses import dataclass
from typing import Any, Literal
from uuid import UUID, uuid4

import psycopg
from psycopg.rows import class_row, dict_row
from psycopg.types.json import Jsonb

from .crypto import SourceCipher

LEASE_SECONDS = 60


@dataclass(frozen=True, slots=True)
class Job:
    id: UUID
    workspace_id: UUID
    kind: Literal["analysis", "refactoring"]
    source_artifact_id: UUID
    lease_token: UUID
    attempt: int
    max_attempts: int


@dataclass(frozen=True, slots=True)
class Work:
    language: str
    declaration: dict[str, Any]
    mode: str | None
    source: str


class JobQueue:
    def __init__(self, connection: psycopg.Connection[Any], cipher: SourceCipher) -> None:
        if not connection.autocommit:
            raise ValueError("JobQueue needs an autocommit connection")
        self._connection = connection
        self._cipher = cipher

    def _enter_workspace(self, workspace_id: UUID) -> None:
        """Row-level security hides customer rows until this is set."""
        self._connection.execute(
            "SELECT set_config('app.workspace_id', %s, true)", (str(workspace_id),)
        )

    def claim(self) -> Job | None:
        with self._connection.cursor(row_factory=class_row(Job)) as cursor:
            return cursor.execute(
                """
                UPDATE jobs SET
                    status = 'RUNNING', attempt = attempt + 1, lease_token = %s,
                    lease_expires_at = now() + make_interval(secs => %s),
                    started_at = coalesce(started_at, now())
                WHERE id = (
                    SELECT id FROM jobs
                    WHERE status = 'QUEUED' AND available_at <= now() AND expires_at > now()
                    ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1
                )
                RETURNING id, workspace_id, kind, source_artifact_id, lease_token,
                    attempt, max_attempts
                """,
                (uuid4(), LEASE_SECONDS),
            ).fetchone()

    def load(self, job: Job) -> Work | None:
        """Return None if the source was erased or has expired."""
        with (
            self._connection.transaction(),
            self._connection.cursor(row_factory=dict_row) as cursor,
        ):
            self._enter_workspace(job.workspace_id)
            row = cursor.execute(
                """
                SELECT analyses.language, analyses.declaration, refactorings.mode,
                    artifact.nonce, artifact.ciphertext
                FROM source_artifacts AS artifact
                JOIN analyses ON analyses.source_artifact_id = artifact.id
                LEFT JOIN refactorings ON refactorings.job_id = %s
                WHERE artifact.id = %s AND artifact.erased_at IS NULL
                    AND artifact.expires_at > now()
                """,
                (job.id, job.source_artifact_id),
            ).fetchone()
        if row is None:
            return None
        source = self._cipher.decrypt(
            row["nonce"], row["ciphertext"], job.workspace_id, job.source_artifact_id
        )
        return Work(row["language"], row["declaration"], row["mode"], source)

    def _finish(self, job: Job, status: str, error: str | None = None) -> bool:
        cursor = self._connection.execute(
            """
            UPDATE jobs SET status = %s, error = %s, finished_at = now(),
                lease_token = NULL, lease_expires_at = NULL
            WHERE id = %s AND status = 'RUNNING' AND lease_token = %s
            """,
            (status, error, job.id, job.lease_token),
        )
        return cursor.rowcount == 1

    def complete_analysis(self, job: Job, report: dict[str, Any]) -> bool:
        """Return False if the lease was lost and the result was discarded."""
        with self._connection.transaction():
            self._enter_workspace(job.workspace_id)
            if not self._finish(job, "SUCCEEDED"):
                return False
            self._connection.execute(
                "UPDATE analyses SET report = %s WHERE job_id = %s", (Jsonb(report), job.id)
            )
        return True

    def complete_refactoring(self, job: Job, result: dict[str, Any], output: str | None) -> bool:
        with self._connection.transaction():
            self._enter_workspace(job.workspace_id)
            # Taking the job row first is what makes erasure safe. Erasing the
            # source cancels its jobs, so it either happens before this and
            # voids the lease, or waits and then sees the output stored below.
            if not self._finish(job, "SUCCEEDED"):
                return False
            output_id = self._store_output(job, output) if output is not None else None
            self._connection.execute(
                "UPDATE refactorings SET result = %s, output_artifact_id = %s WHERE job_id = %s",
                (Jsonb(result), output_id, job.id),
            )
        return True

    def _store_output(self, job: Job, output: str) -> UUID:
        artifact_id = uuid4()
        nonce, ciphertext = self._cipher.encrypt(output, job.workspace_id, artifact_id)
        self._connection.execute(
            """
            INSERT INTO source_artifacts
                (id, workspace_id, parent_id, key_id, nonce, ciphertext, expires_at)
            SELECT %s, workspace_id, id, %s, %s, %s, expires_at
            FROM source_artifacts WHERE id = %s
            """,
            (artifact_id, self._cipher.key_id, nonce, ciphertext, job.source_artifact_id),
        )
        return artifact_id

    def fail(self, job: Job, error: str) -> bool:
        return self._finish(job, "FAILED", error)

    def retry(self, job: Job, error: str) -> bool:
        """Requeue with exponential backoff, or fail once attempts run out."""
        if job.attempt >= job.max_attempts:
            return self.fail(job, error)
        cursor = self._connection.execute(
            """
            UPDATE jobs SET status = 'QUEUED', lease_token = NULL, lease_expires_at = NULL,
                available_at = now() + make_interval(secs => %s)
            WHERE id = %s AND status = 'RUNNING' AND lease_token = %s
            """,
            (2**job.attempt, job.id, job.lease_token),
        )
        return cursor.rowcount == 1

    def run_maintenance(self) -> dict[str, int]:
        row = self._connection.execute("SELECT run_maintenance()").fetchone()
        return dict(row[0]) if row else {}
