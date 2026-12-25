"""Shared fixtures. Database tests get a database of their own, rebuilt from the
real migrations, so they cannot take jobs created by other test suites."""

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest

ROOT = Path(__file__).parents[3]
SCHEMAS = ROOT / "packages" / "contracts" / "schema"
DATABASE = "tracefold_worker_test"


def database_url(role: str, database: str = DATABASE) -> str:
    return f"postgres://{role}:{role}@127.0.0.1:5442/{database}"


@pytest.fixture(scope="session")
def _migrated_database() -> None:
    with psycopg.connect(database_url("tracefold_owner", "postgres"), autocommit=True) as admin:
        admin.execute(f"DROP DATABASE IF EXISTS {DATABASE} WITH (FORCE)")
        admin.execute(f"CREATE DATABASE {DATABASE}")
    with psycopg.connect(database_url("tracefold_owner")) as owner:
        for migration in sorted((ROOT / "packages/database/migrations").glob("*.sql")):
            owner.execute(migration.read_bytes())


@pytest.fixture
def owner(_migrated_database: None) -> Iterator[psycopg.Connection[Any]]:
    with psycopg.connect(database_url("tracefold_owner"), autocommit=True) as connection:
        connection.execute("TRUNCATE workspaces CASCADE")
        yield connection


@pytest.fixture
def worker_connection(owner: psycopg.Connection[Any]) -> Iterator[psycopg.Connection[Any]]:
    with psycopg.connect(database_url("tracefold_worker"), autocommit=True) as connection:
        yield connection
