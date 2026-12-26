"""Typed configuration, validated once when the worker starts."""

import base64
import binascii
from typing import Annotated, Literal, Self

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
    ai_assist_provider: Literal["openai", "anthropic"] | None = None
    ai_assist_model: str | None = None
    """The provider's default model if not set."""
    openai_api_key: SecretStr | None = None
    anthropic_api_key: SecretStr | None = None

    @model_validator(mode="after")
    def _has_key(self) -> Self:
        keys = {"openai": self.openai_api_key, "anthropic": self.anthropic_api_key}
        provider = self.ai_assist_provider
        if provider and not keys[provider]:
            raise ValueError(f"{provider.upper()}_API_KEY is required for AI_ASSIST_PROVIDER")
        return self
