import 'server-only';
import { randomBytes } from 'node:crypto';
import type {
  CreateInvitation,
  Invitation,
  InvitationPreview,
  Workspace,
} from '@tracefold/contracts';
import {
  customRoles,
  invitations,
  type Transaction,
  users,
  withWorkspace,
  workspaceMembers,
  workspaces,
} from '@tracefold/database';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { recordEvent } from './audit';
import { keyedHash } from './crypto';
import { database } from './database';
import { env } from './env';
import { ApiError, notFound } from './errors';
import { invitationEmail, sendMail } from './mail';
import { describeRole, resolveRole } from './roles';
import { lockWorkspace, requireSeat } from './usage';

const LIFETIME_MS = 7 * 24 * 3_600_000;

/**
 * 16 bytes of workspace id, then 32 random bytes. The id only says where to
 * look; the random part is what proves the invitation.
 */
const newToken = (workspaceId: string) =>
  Buffer.concat([Buffer.from(workspaceId.replaceAll('-', ''), 'hex'), randomBytes(32)]).toString(
    'base64url',
  );

function workspaceIn(token: string): string {
  const hex = Buffer.from(token, 'base64url').subarray(0, 16).toString('hex');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const toInvitation = (
  row: typeof invitations.$inferSelect,
  custom: typeof customRoles.$inferSelect | null,
): Invitation => ({
  id: row.id,
  email: row.email,
  role: row.role,
  role_name: describeRole(row.role, custom).role_name,
  created_at: row.createdAt.toISOString(),
  expires_at: row.expiresAt.toISOString(),
});

const hasCustomRole = and(
  eq(customRoles.workspaceId, invitations.workspaceId),
  eq(customRoles.id, invitations.customRoleId),
);

const isPending = (workspaceId: string) =>
  and(
    eq(invitations.workspaceId, workspaceId),
    isNull(invitations.acceptedAt),
    gt(invitations.expiresAt, new Date()),
  );

export function listInvitations(workspaceId: string): Promise<Invitation[]> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const rows = await tx
      .select()
      .from(invitations)
      .leftJoin(customRoles, hasCustomRole)
      .where(isPending(workspaceId))
      .orderBy(desc(invitations.createdAt));
    return rows.map(({ invitations: row, custom_roles: custom }) => toInvitation(row, custom));
  });
}

/** Inviting the same address again replaces the earlier link. */
export async function createInvitation(
  workspace: Workspace,
  actorId: string,
  { email, ...wanted }: CreateInvitation,
): Promise<Invitation> {
  if (workspace.kind === 'personal') {
    throw new ApiError('conflict', 'Create an organization to work with other people.');
  }
  const workspaceId = workspace.id;
  const token = newToken(workspaceId);
  const invitation = await withWorkspace(database(), workspaceId, async (tx) => {
    const [member] = await tx
      .select({ id: users.id })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(users.email, email)));
    if (member) throw new ApiError('conflict', 'This person is already a member.');
    const { columns, name, custom } = await resolveRole(tx, workspace, wanted);
    await requireSeat(tx, workspaceId, email);
    const values = {
      ...columns,
      tokenHash: keyedHash('invitation', token),
      invitedBy: actorId,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + LIFETIME_MS),
    };
    const [row] = await tx
      .insert(invitations)
      .values({ workspaceId, email, ...values })
      .onConflictDoUpdate({
        target: [invitations.workspaceId, invitations.email],
        targetWhere: sql`${invitations.acceptedAt} is null`,
        set: values,
      })
      .returning();
    if (!row) throw new Error('The invitation was not stored.');
    const details = { email, role: name };
    await recordEvent(tx, { workspaceId, actorId, action: 'invitation.created', details });
    return toInvitation(row, custom);
  });
  sendMail(invitationEmail(email, workspace.name, `${env().APP_URL}/invitation#${token}`));
  return invitation;
}

export function revokeInvitation(workspaceId: string, actorId: string, id: string): Promise<void> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const [revoked] = await tx
      .delete(invitations)
      .where(and(eq(invitations.id, id), isPending(workspaceId)))
      .returning();
    if (!revoked) throw notFound();
    const details = { email: revoked.email };
    await recordEvent(tx, { workspaceId, actorId, action: 'invitation.revoked', details });
  });
}

async function selectByToken(tx: Transaction, token: string) {
  const isThisToken = eq(invitations.tokenHash, keyedHash('invitation', token));
  const [row] = await tx
    .select()
    .from(invitations)
    .innerJoin(workspaces, eq(workspaces.id, invitations.workspaceId))
    .leftJoin(customRoles, hasCustomRole)
    .where(and(isThisToken, isPending(workspaceIn(token))))
    .for('update', { of: invitations });
  if (!row) {
    throw new ApiError('not_found', 'This invitation was used, withdrawn or has expired.');
  }
  return {
    invitation: row.invitations,
    name: row.workspaces.name ?? '',
    role: describeRole(row.invitations.role, row.custom_roles),
  };
}

export function previewInvitation(token: string): Promise<InvitationPreview> {
  return withWorkspace(database(), workspaceIn(token), async (tx) => {
    const { invitation, name, role } = await selectByToken(tx, token);
    return {
      ...{ workspace_name: name, email: invitation.email, role: invitation.role },
      ...{ role_name: role.role_name, permissions: role.permissions },
    };
  });
}

/** The link is not enough: the account must own the address it was sent to. */
export function acceptInvitation(
  token: string,
  user: { id: string; name: string; email: string },
): Promise<{ workspace_id: string }> {
  const workspaceId = workspaceIn(token);
  return withWorkspace(database(), workspaceId, async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const { invitation, role: held } = await selectByToken(tx, token);
    if (invitation.email !== user.email) {
      throw new ApiError('forbidden', `This invitation is for ${invitation.email}.`);
    }
    // The invitation held a seat, but the plan may have shrunk since.
    await requireSeat(tx, workspaceId, invitation.email);
    const { role, customRoleId } = invitation;
    const joined = await tx
      .insert(workspaceMembers)
      .values({ workspaceId, userId: user.id, role, customRoleId })
      .onConflictDoNothing()
      .returning();
    await tx
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(eq(invitations.id, invitation.id));
    if (joined.length > 0) {
      const details = { member: user.name, role: role === 'custom' ? held.role_name : role };
      await recordEvent(tx, { workspaceId, actorId: user.id, action: 'member.joined', details });
    }
    return { workspace_id: workspaceId };
  });
}
