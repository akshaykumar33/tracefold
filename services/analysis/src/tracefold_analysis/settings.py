"""Typed configuration, validated once when the worker starts."""

import base64
import binascii
from typing import Annotated, Self

from pydantic import Field, PlainValidator, SecretBytes, SecretStr, model_validator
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
    ai_assist_enabled: bool = False
    ai_assist_model: str = "claude-opus-5-6"
    anthropic_api_key: SecretStr | None = None

    @model_validator(mode="after")
    def _has_key(self) -> Self:
        if self.ai_assist_enabled and not self.anthropic_api_key:
            raise ValueError("ANTHROPIC_API_KEY is required when AI_ASSIST_ENABLED is true")
        return self
