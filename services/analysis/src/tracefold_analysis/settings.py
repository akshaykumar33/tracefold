"""Typed configuration, validated once when the worker starts."""

import base64
import binascii
from typing import Annotated

from pydantic import Field, PlainValidator, SecretBytes, SecretStr
from pydantic_settings import BaseSettings


def _decode_key(value: object) -> SecretBytes:
    try:
        key = base64.b64decode(str(value), validate=True)
    except binascii.Error:
        key = b""
    if len(key) != 32:
        raise ValueError("must be 32 bytes, base64 encoded")
    return SecretBytes(key)


class Settings(BaseSettings):
    database_worker_url: SecretStr
    source_encryption_key: Annotated[SecretBytes, PlainValidator(_decode_key)]
    source_encryption_key_id: str
    job_timeout_seconds: float = Field(default=20, gt=0, le=300)
    poll_interval_seconds: float = Field(default=0.5, gt=0)
    maintenance_interval_seconds: float = Field(default=30, gt=0)
