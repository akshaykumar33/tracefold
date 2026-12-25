import 'server-only';
import { randomBytes } from 'node:crypto';
import {
  type ApiKey,
  type ApiKeyAccess,
  apiKeyPermissions,
  type CreateApiKey,
  type CreatedApiKey,
  type Permission,
  type Workspace,
  type WorkspaceRole,
} from '@tracefold/contracts';
import { apiKeys, users, withWorkspace } from '@tracefold/database';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { recordEvent } from './audit';
import { keyedHash } from './crypto';
import { database } from './database';
import { ApiError, notFound } from './errors';
import { permissionsOf } from './roles';
import { lockWorkspace } from './usage';

/** Lets people and secret scanners recognise a leaked key. */
const PREFIX = 'tracefold_';
const TOKEN = new RegExp(`^${PREFIX}[\\w-]{43}$`);
const MAX_KEYS_PER_MEMBER = 20;
const DAY_MS = 24 * 3_600_000;

/** Other schemes are left alone: a proxy may use them for its own password. */
export function bearerToken(request: NextRequest): string | null {
  return /^bearer\b\s*(.*)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? null;
}

interface KeyRow extends Record<string, unknown> {
  workspace_id: string;
  user_id: string;
  access: ApiKeyAccess;
  role: WorkspaceRole;
  custom_permissions: string[] | null;
}

/** What a key may do now: its own limit, and what its owner's role allows. */
export async function findApiKey(token: string) {
  const [key] = TOKEN.test(token)
    ? (
        await database().execute<KeyRow>(
          sql`select * from use_api_key(${keyedHash('api_key', token)})`,
        )
      ).rows
    : [];
  if (!key) {
    throw new ApiError('invalid_api_key', 'This API key is wrong, expired or was revoked.');
  }
  const held = permissionsOf(key.role, key.custom_permissions);
  const permissions: readonly Permission[] = apiKeyPermissions[key.access].filter((permission) =>
    held.includes(permission),
  );
  return { workspaceId: key.workspace_id, userId: key.user_id, permissions };
}

const toApiKey = (row: typeof apiKeys.$inferSelect, createdBy: string): ApiKey => ({
  id: row.id,
  name: row.name,
  access: row.access,
  hint: row.hint,
  created_by: createdBy,
  created_at: row.createdAt.toISOString(),
  expires_at: row.expiresAt.toISOString(),
  last_used_at: row.lastUsedAt?.toISOString() ?? null,
});

/** Members see and revoke their own keys. Whoever manages members, everyone's. */
const isManageable = (workspace: Workspace, userId: string) =>
  and(
    eq(apiKeys.workspaceId, workspace.id),
    workspace.permissions.includes('member:manage') ? undefined : eq(apiKeys.userId, userId),
  );

export function listApiKeys(workspace: Workspace, userId: string): Promise<ApiKey[]> {
  return withWorkspace(database(), workspace.id, async (tx) => {
    const rows = await tx
      .select({ key: apiKeys, createdBy: users.name })
      .from(apiKeys)
      .innerJoin(users, eq(users.id, apiKeys.userId))
      .where(isManageable(workspace, userId))
      .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
    return rows.map(({ key, createdBy }) => toApiKey(key, createdBy));
  });
}

export function createApiKey(
  { id: workspaceId }: Workspace,
  user: { id: string; name: string },
  { name, access, expires_in_days }: CreateApiKey,
): Promise<CreatedApiKey> {
  const token = PREFIX + randomBytes(32).toString('base64url');
  return withWorkspace(database(), workspaceId, async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const [existing] = await tx
      .select({ count: count() })
      .from(apiKeys)
      .where(and(eq(apiKeys.workspaceId, workspaceId), eq(apiKeys.userId, user.id)));
    if ((existing?.count ?? 0) >= MAX_KEYS_PER_MEMBER) {
      throw new ApiError(
        'conflict',
        `You have ${MAX_KEYS_PER_MEMBER} keys here. Revoke one first.`,
      );
    }
    const [row] = await tx
      .insert(apiKeys)
      .values({
        ...{ workspaceId, userId: user.id, name, access },
        ...{ tokenHash: keyedHash('api_key', token), hint: token.slice(-4) },
        expiresAt: new Date(Date.now() + expires_in_days * DAY_MS),
      })
      .returning();
    if (!row) throw new Error('The API key was not stored.');
    await recordEvent(tx, {
      ...{ workspaceId, actorId: user.id, action: 'api_key.created' },
      details: { name, access },
    });
    return { ...toApiKey(row, user.name), token };
  });
}

export function revokeApiKey(workspace: Workspace, userId: string, id: string): Promise<void> {
  return withWorkspace(database(), workspace.id, async (tx) => {
    const [revoked] = await tx
      .delete(apiKeys)
      .where(and(eq(apiKeys.id, id), isManageable(workspace, userId)))
      .returning();
    if (!revoked) throw notFound();
    await recordEvent(tx, {
      ...{ workspaceId: workspace.id, actorId: userId, action: 'api_key.revoked' },
      details: { name: revoked.name },
    });
  });
}
