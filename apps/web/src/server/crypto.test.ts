import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSource, encryptSource } from './crypto';

describe('source encryption', () => {
  it('writes the format the analysis worker reads', () => {
    const ref = {
      workspaceId: '00000000-0000-4000-8000-000000000001',
      artifactId: '00000000-0000-4000-8000-000000000002',
    };
    const { ciphertext } = encryptSource("print('héllo')", ref, Buffer.alloc(12));
    // The same vector is asserted in services/analysis/tests/test_worker.py.
    expect(ciphertext.toString('base64')).toBe('vtUpUzlITAbE56m/1dS0gDQuUg2ZwqbqZVHQ+JmYHQ==');
  });

  it('round-trips, and refuses a ciphertext moved to another row', () => {
    const ref = { workspaceId: randomUUID(), artifactId: randomUUID() };
    const { nonce, ciphertext } = encryptSource('code 🙂', ref);
    expect(decryptSource(nonce, ciphertext, ref)).toBe('code 🙂');
    const elsewhere = { ...ref, artifactId: randomUUID() };
    expect(() => decryptSource(nonce, ciphertext, elsewhere)).toThrow();
  });
});
