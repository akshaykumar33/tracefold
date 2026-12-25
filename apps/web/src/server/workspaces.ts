import 'server-only';
import { randomUUID } from 'node:crypto';
import type {
  ChangeRole,
  Member,
  Permission,
  Workspace,
  WorkspaceRole,
} from '@tracefold/contracts';
import {
  customRoles,
  guestSessions,
  type Transaction,
  users,
  withWorkspace,
  workspaceMembers,
  workspaces,
} from '@tracefold/database';
import { and, eq, sql } from 'drizzle-orm';
import { recordEvent } from './audit';
import { database } from './database';
import { ApiError, databaseError, notFound } from './errors';
import { describeRole, permissionsOf, requireCover, resolveRole } from './roles';

interface WorkspaceRow extends Record<string, unknown> {
  id: string;
  name: string;
  kind: Workspace['kind'];
  role: WorkspaceRole;
  custom_role_id: string | null;
  custom_name: string | null;
  custom_permissions: Permission[] | null;
}

export async function listWorkspaces(userId: string): Promise<Workspace[]> {
  const { rows } = await database().execute<WorkspaceRow>(
    sql`select * from workspaces_of(${userId})`,
  );
  return rows.map(({ id, name, kind, role, custom_role_id, custom_name, custom_permissions }) => {
    const custom = custom_role_id && {
      ...{ id: custom_role_id, name: custom_name ?? '' },
      permissions: custom_permissions ?? [],
    };
    return { id, name, kind, role, ...describeRole(role, custom || null) };
  });
}

const isDuplicate = (error: unknown) => databaseError(error)?.code === '23505';

/**
 * Gives a new account its own workspace. The one the visitor has been using
 * anonymously becomes it, so work done before signing up is kept.
 */
export async function ensurePersonalWorkspace(
  userId: string,
  guestWorkspaceId: string | null,
): Promise<void> {
  const id = guestWorkspaceId ?? randomUUID();
  const personal = { kind: 'personal', name: 'Personal', personalUserId: userId } as const;
  try {
    await withWorkspace(database(), id, async (tx) => {
      if (guestWorkspaceId) {
        const adopted = await tx
          .update(workspaces)
          .set(personal)
          .where(and(eq(workspaces.id, id), eq(workspaces.kind, 'guest')))
          .returning({ id: workspaces.id });
        if (adopted.length === 0) return;
        await tx.delete(guestSessions).where(eq(guestSessions.workspaceId, id));
      } else {
        await tx.insert(workspaces).values({ id, ...personal });
      }
      await tx.insert(workspaceMembers).values({ workspaceId: id, userId, role: 'owner' });
    });
  } catch (error) {
    // Two first requests at once: the other one has already done this.
    if (!isDuplicate(error)) throw error;
  }
}

export async function createOrganization(userId: string, name: string): Promise<Workspace> {
  const id = randomUUID();
  await withWorkspace(database(), id, async (tx) => {
    await tx.insert(workspaces).values({ id, kind: 'organization', name });
    await tx.insert(workspaceMembers).values({ workspaceId: id, userId, role: 'owner' });
    const details = { name };
    await recordEvent(tx, {
      workspaceId: id,
      actorId: userId,
      action: 'workspace.created',
      details,
    });
  });
  return { id, name, kind: 'organization', role: 'owner', ...describeRole('owner', null) };
}

export async function renameWorkspace(
  workspace: Workspace,
  actorId: string,
  name: string,
): Promise<Workspace> {
  const workspaceId = workspace.id;
  await withWorkspace(database(), workspaceId, async (tx) => {
    await tx.update(workspaces).set({ name }).where(eq(workspaces.id, workspaceId));
    const details = { from: workspace.name, to: name };
    await recordEvent(tx, { workspaceId, actorId, action: 'workspace.renamed', details });
  });
  return { ...workspace, name };
}

/** Deletes the workspace with its members, reports, source and history. */
export async function deleteWorkspace(workspace: Workspace): Promise<void> {
  if (workspace.kind === 'personal') {
    throw new ApiError('conflict', 'A personal workspace is deleted together with your account.');
  }
  await withWorkspace(database(), workspace.id, (tx) =>
    tx.delete(workspaces).where(eq(workspaces.id, workspace.id)),
  );
}

const hasCustomRole = and(
  eq(customRoles.workspaceId, workspaceMembers.workspaceId),
  eq(customRoles.id, workspaceMembers.customRoleId),
);

export function listMembers(workspaceId: string): Promise<Member[]> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const rows = await tx
      .select()
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .leftJoin(customRoles, hasCustomRole)
      .where(eq(workspaceMembers.workspaceId, workspaceId))
      .orderBy(workspaceMembers.createdAt, workspaceMembers.userId);
    return rows.map(({ workspace_members: member, users: user, custom_roles: custom }) => ({
      user_id: user.id,
      name: user.name,
      email: user.email,
      role: member.role,
      ...describeRole(member.role, custom),
      joined_at: member.createdAt.toISOString(),
    }));
  });
}

const isMember = (workspaceId: string, userId: string) =>
  and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId));

/** Names of the organizations that would be left without an owner. */
export async function soleOwnerships(userId: string): Promise<string[]> {
  const owned = (await listWorkspaces(userId)).filter(
    ({ kind, role }) => kind === 'organization' && role === 'owner',
  );
  const names: string[] = [];
  for (const { id, name } of owned) {
    const owners = (await listMembers(id)).filter(({ role }) => role === 'owner');
    if (owners.length === 1) names.push(name);
  }
  return names;
}

interface MemberChange {
  workspace: Workspace;
  actorId: string;
  userId: string;
}

async function selectMember(tx: Transaction, workspaceId: string, userId: string) {
  const [row] = await tx
    .select({ role: workspaceMembers.role, name: users.name, custom: customRoles })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .leftJoin(customRoles, hasCustomRole)
    .where(isMember(workspaceId, userId))
    .for('update', { of: workspaceMembers });
  if (!row) throw notFound();
  const { role, name, custom } = row;
  return {
    ...{ role, name, customRoleId: custom?.id ?? null },
    roleName: custom?.name ?? role,
    permissions: permissionsOf(role, custom?.permissions),
  };
}

/** The database refuses to lose the last owner, even in a race. */
async function keepingAnOwner<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (databaseError(error)?.constraint !== 'workspace_members_owner_check') throw error;
    throw new ApiError('conflict', 'Make someone else an owner first. A workspace needs one.');
  }
}

export function changeRole(
  { workspace, actorId, userId }: MemberChange,
  wanted: ChangeRole,
): Promise<void> {
  const workspaceId = workspace.id;
  return keepingAnOwner(
    withWorkspace(database(), workspaceId, async (tx) => {
      const member = await selectMember(tx, workspaceId, userId);
      requireCover(workspace, member.permissions);
      const { columns, name } = await resolveRole(tx, workspace, wanted);
      if (member.role === columns.role && member.customRoleId === columns.customRoleId) return;
      await tx.update(workspaceMembers).set(columns).where(isMember(workspaceId, userId));
      const details = { member: member.name, from: member.roleName, to: name };
      await recordEvent(tx, { workspaceId, actorId, action: 'member.role_changed', details });
    }),
  );
}

export function removeMember({ workspace, actorId, userId }: MemberChange): Promise<void> {
  const workspaceId = workspace.id;
  const isLeaving = actorId === userId;
  return keepingAnOwner(
    withWorkspace(database(), workspaceId, async (tx) => {
      const member = await selectMember(tx, workspaceId, userId);
      if (!isLeaving) requireCover(workspace, member.permissions);
      await tx.delete(workspaceMembers).where(isMember(workspaceId, userId));
      const action = isLeaving ? 'member.left' : 'member.removed';
      const details = { member: member.name };
      await recordEvent(tx, { workspaceId, actorId, action, details });
    }),
  );
}
