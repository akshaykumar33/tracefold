import 'server-only';
import {
  type ChangeRole,
  covers,
  type CustomRole,
  grantablePermissionSchema,
  type Permission,
  rolePermissions,
  roles,
  type SaveCustomRole,
  type Workspace,
  type WorkspaceRole,
} from '@tracefold/contracts';
import {
  customRoles,
  invitations,
  type Transaction,
  withWorkspace,
  workspaceMembers,
} from '@tracefold/database';
import { and, count, eq, gt, isNull, sql } from 'drizzle-orm';
import { recordEvent } from './audit';
import { database } from './database';
import { ApiError, databaseError, notFound } from './errors';
import { lockWorkspace } from './usage';

const MAX_ROLES = 20;

type RoleRow = typeof customRoles.$inferSelect;

/** Ignores a stored permission that this version does not know. */
const known = (stored: readonly string[]): Permission[] =>
  grantablePermissionSchema.options.filter((permission) => stored.includes(permission));

/** The one place that turns a stored role into what it allows. */
export function permissionsOf(
  role: WorkspaceRole,
  custom: readonly string[] | null | undefined,
): readonly Permission[] {
  return role === 'custom' ? known(custom ?? []) : rolePermissions[role];
}

export const describeRole = (
  role: WorkspaceRole,
  custom: { id: string; name: string; permissions: readonly string[] } | null,
) => ({
  custom_role_id: custom?.id ?? null,
  role_name: role === 'custom' ? (custom?.name ?? '') : roles[role].label,
  permissions: [...permissionsOf(role, custom?.permissions)],
});

/**
 * Nobody can hand out, change or remove a role that allows more than their
 * own. Otherwise managing members would be a way to gain everything else.
 */
export function requireCover(actor: Workspace, given: readonly Permission[]): void {
  if (covers(actor.permissions, given)) return;
  throw new ApiError('forbidden', 'That role allows more than yours does.');
}

/** Finds the role someone wants to give, and checks that they may. */
export async function resolveRole<Role extends WorkspaceRole>(
  tx: Transaction,
  actor: Workspace,
  { role, custom_role_id }: Omit<ChangeRole, 'role'> & { role: Role },
) {
  let custom: RoleRow | null = null;
  if (custom_role_id) {
    // The lock keeps what was checked true until this change is stored.
    const [row] = await tx
      .select()
      .from(customRoles)
      .where(and(eq(customRoles.workspaceId, actor.id), eq(customRoles.id, custom_role_id)))
      .for('share');
    if (!row) throw new ApiError('not_found', 'This role was deleted.');
    custom = row;
  }
  requireCover(actor, permissionsOf(role, custom?.permissions));
  return {
    columns: { role, customRoleId: custom?.id ?? null },
    name: role === 'custom' ? (custom?.name ?? '') : role,
    custom,
  };
}

const toCustomRole = ({ id, name, permissions }: RoleRow, members: number): CustomRole => ({
  id,
  name,
  permissions: known(permissions),
  members,
});

const membersWith = async (tx: Transaction, workspaceId: string, roleId: string) =>
  tx.$count(
    workspaceMembers,
    and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.customRoleId, roleId)),
  );

export function listCustomRoles(workspaceId: string): Promise<CustomRole[]> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const rows = await tx
      .select({ role: customRoles, members: count(workspaceMembers.userId) })
      .from(customRoles)
      .leftJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.workspaceId, customRoles.workspaceId),
          eq(workspaceMembers.customRoleId, customRoles.id),
        ),
      )
      .where(eq(customRoles.workspaceId, workspaceId))
      .groupBy(customRoles.id)
      .orderBy(sql`lower(${customRoles.name})`);
    return rows.map(({ role, members }) => toCustomRole(role, members));
  });
}

/** The database decides, so two people cannot take one name at once. */
async function withUniqueName<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (databaseError(error)?.constraint !== 'custom_roles_name_key') throw error;
    throw new ApiError('conflict', 'This workspace already has a role with that name.');
  }
}

const storable = ({ name, permissions }: SaveCustomRole) => ({
  name,
  permissions: [...permissions],
});

// Only owners and administrators define roles, and they hold everything a
// custom role can allow. That is why these do not call requireCover.

export function createCustomRole(
  workspace: Workspace,
  actorId: string,
  wanted: SaveCustomRole,
): Promise<CustomRole> {
  if (workspace.kind === 'personal') {
    throw new ApiError('conflict', 'Create an organization to work with other people.');
  }
  const workspaceId = workspace.id;
  return withUniqueName(
    withWorkspace(database(), workspaceId, async (tx) => {
      await lockWorkspace(tx, workspaceId);
      const existing = await tx.$count(customRoles, eq(customRoles.workspaceId, workspaceId));
      if (existing >= MAX_ROLES) {
        throw new ApiError('conflict', `A workspace can define ${MAX_ROLES} roles.`);
      }
      const [row] = await tx
        .insert(customRoles)
        .values({ workspaceId, ...storable(wanted) })
        .returning();
      if (!row) throw new Error('The role was not stored.');
      const details = { role: row.name, permissions: row.permissions.join(', ') };
      await recordEvent(tx, { workspaceId, actorId, action: 'role.created', details });
      return toCustomRole(row, 0);
    }),
  );
}

export function saveCustomRole(
  workspaceId: string,
  actorId: string,
  roleId: string,
  wanted: SaveCustomRole,
): Promise<CustomRole> {
  return withUniqueName(
    withWorkspace(database(), workspaceId, async (tx) => {
      const [row] = await tx
        .update(customRoles)
        .set(storable(wanted))
        .where(and(eq(customRoles.workspaceId, workspaceId), eq(customRoles.id, roleId)))
        .returning();
      if (!row) throw notFound();
      const details = { role: row.name, permissions: row.permissions.join(', ') };
      await recordEvent(tx, { workspaceId, actorId, action: 'role.changed', details });
      return toCustomRole(row, await membersWith(tx, workspaceId, roleId));
    }),
  );
}

export async function deleteCustomRole(
  workspaceId: string,
  actorId: string,
  roleId: string,
): Promise<void> {
  const inUse = () =>
    new ApiError('conflict', 'Members or pending invitations have this role. Change those first.');
  try {
    await withWorkspace(database(), workspaceId, async (tx) => {
      const [row] = await tx
        .select()
        .from(customRoles)
        .where(and(eq(customRoles.workspaceId, workspaceId), eq(customRoles.id, roleId)))
        .for('update');
      if (!row) throw notFound();
      const pending = await tx.$count(
        invitations,
        and(
          eq(invitations.workspaceId, workspaceId),
          eq(invitations.customRoleId, roleId),
          isNull(invitations.acceptedAt),
          gt(invitations.expiresAt, new Date()),
        ),
      );
      if (pending > 0) throw inUse();
      await tx.delete(customRoles).where(eq(customRoles.id, roleId));
      const details = { role: row.name };
      await recordEvent(tx, { workspaceId, actorId, action: 'role.deleted', details });
    });
  } catch (error) {
    if (databaseError(error)?.constraint === 'workspace_members_custom_role_fk') throw inUse();
    throw error;
  }
}
