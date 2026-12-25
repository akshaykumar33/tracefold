import 'server-only';
import { idempotencyKeys, type Transaction } from '@tracefold/database';
import { and, eq, lte } from 'drizzle-orm';
import { keyedHash } from './crypto';
import { ApiError } from './errors';

const RETENTION_MS = 24 * 3_600_000;

export interface IdempotentRequest {
  key: string | null;
  /** Everything that makes two requests the same. Only its hash is stored. */
  fingerprint: string;
}

/**
 * Claims the key for `resourceId`, or returns the resource an earlier request
 * created with it. A concurrent duplicate waits here on the unique index until
 * the first request commits.
 */
export async function claimIdempotencyKey(
  tx: Transaction,
  workspaceId: string,
  { key, fingerprint }: IdempotentRequest,
  resourceId: string,
): Promise<string> {
  if (key === null) return resourceId;
  const isThisKey = and(eq(idempotencyKeys.workspaceId, workspaceId), eq(idempotencyKeys.key, key));
  const requestHash = keyedHash('request', fingerprint);
  await tx
    .delete(idempotencyKeys)
    .where(and(isThisKey, lte(idempotencyKeys.expiresAt, new Date())));
  const expiresAt = new Date(Date.now() + RETENTION_MS);
  const claimed = await tx
    .insert(idempotencyKeys)
    .values({ workspaceId, key, requestHash, resourceId, expiresAt })
    .onConflictDoNothing()
    .returning({ key: idempotencyKeys.key });
  if (claimed.length > 0) return resourceId;

  const [existing] = await tx.select().from(idempotencyKeys).where(isThisKey);
  if (!existing?.requestHash.equals(requestHash)) {
    throw new ApiError(
      'idempotency_key_reused',
      'This Idempotency-Key was already used for a different request.',
    );
  }
  return existing.resourceId;
}
