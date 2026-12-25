"""AES-256-GCM for stored source. The web server implements the same format."""

import os
from uuid import UUID

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

NONCE_BYTES = 12


class SourceCipher:
    def __init__(self, key: bytes, key_id: str) -> None:
        self._aead = AESGCM(key)
        self.key_id = key_id

    @staticmethod
    def _context(workspace_id: UUID, artifact_id: UUID) -> bytes:
        """Bind a ciphertext to its row, so it cannot be moved to another."""
        return f"{workspace_id}:{artifact_id}".encode()

    def encrypt(self, source: str, workspace_id: UUID, artifact_id: UUID) -> tuple[bytes, bytes]:
        nonce = os.urandom(NONCE_BYTES)
        context = self._context(workspace_id, artifact_id)
        return nonce, self._aead.encrypt(nonce, source.encode(), context)

    def decrypt(
        self, nonce: bytes, ciphertext: bytes, workspace_id: UUID, artifact_id: UUID
    ) -> str:
        context = self._context(workspace_id, artifact_id)
        return self._aead.decrypt(nonce, ciphertext, context).decode()
