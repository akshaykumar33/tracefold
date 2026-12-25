import 'server-only';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { env } from './env';

const NONCE_BYTES = 12;
const TAG_BYTES = 16;

interface ArtifactRef {
  workspaceId: string;
  artifactId: string;
}

/** Bind a ciphertext to its row, so it cannot be moved to another. */
const context = ({ workspaceId, artifactId }: ArtifactRef) =>
  Buffer.from(`${workspaceId}:${artifactId}`);

/** AES-256-GCM. The analysis worker implements the same format in Python. */
export function encryptSource(source: string, ref: ArtifactRef, nonce = randomBytes(NONCE_BYTES)) {
  const cipher = createCipheriv('aes-256-gcm', env().SOURCE_ENCRYPTION_KEY, nonce);
  cipher.setAAD(context(ref));
  const ciphertext = Buffer.concat([
    cipher.update(source, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  return { nonce, ciphertext, keyId: env().SOURCE_ENCRYPTION_KEY_ID };
}

export function decryptSource(nonce: Buffer, ciphertext: Buffer, ref: ArtifactRef): string {
  const decipher = createDecipheriv('aes-256-gcm', env().SOURCE_ENCRYPTION_KEY, nonce, {
    authTagLength: TAG_BYTES,
  });
  decipher.setAAD(context(ref));
  decipher.setAuthTag(ciphertext.subarray(-TAG_BYTES));
  const body = ciphertext.subarray(0, -TAG_BYTES);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
}

/** Keyed, so values with little entropy cannot be recovered by guessing. */
export const keyedHash = (
  purpose: 'session' | 'address' | 'request' | 'auth' | 'limit' | 'invitation' | 'api_key',
  value: string,
): Buffer => createHmac('sha256', env().SESSION_SECRET).update(`${purpose}\0${value}`).digest();
