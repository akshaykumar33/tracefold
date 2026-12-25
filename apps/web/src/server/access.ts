import 'server-only';
import {
  type Analysis,
  guestPermissions,
  type Permission,
  rolePermissions,
  type Workspace,
} from '@tracefold/contracts';
import { sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { bearerToken, findApiKey } from './api-keys';
import { auth } from './auth';
import { database } from './database';
import { ApiError, notFound } from './errors';
import { findGuestWorkspace } from './session';
import { ensurePersonalWorkspace, listWorkspaces } from './workspaces';

export const WORKSPACE_COOKIE = 'tracefold-workspace';

export interface Access {
  workspaceId: string;
  /** Null for an anonymous visitor, who may do anything in their own workspace. */
  userId: string | null;
  permissions: readonly Permission[];
}

/** The signed-in person. Does not extend the session; `GET /me` does that. */
async function findUser(request: NextRequest) {
  const session = await auth().api.getSession({
    headers: request.headers,
    query: { disableRefresh: true },
  });
  return session?.user ?? null;
}

/** Keys are for work, not for managing who may do it. */
export function refuseApiKey(request: NextRequest): void {
  if (bearerToken(request) === null) return;
  throw new ApiError('forbidden', 'An API key cannot do this. Sign in with a browser.');
}

export async function requireUser(request: NextRequest) {
  refuseApiKey(request);
  const user = await findUser(request);
  if (!user) throw new ApiError('sign_in_required', 'Sign in to continue.');
  return user;
}

/** The person's workspaces, creating their personal one on first use. */
export async function workspacesFor(request: NextRequest, userId: string) {
  let workspaces = await listWorkspaces(userId);
  if (!workspaces.some(({ kind }) => kind === 'personal')) {
    await ensurePersonalWorkspace(userId, await findGuestWorkspace(request));
    workspaces = await listWorkspaces(userId);
  }
  const chosen = request.cookies.get(WORKSPACE_COOKIE)?.value;
  const active =
    workspaces.find(({ id }) => id === chosen) ??
    workspaces.find(({ kind }) => kind === 'personal');
  if (!active) throw new Error('The personal workspace is missing.');
  return { workspaces, active };
}

function check(workspace: Workspace, permission: Permission): void {
  if (rolePermissions[workspace.role].includes(permission)) return;
  throw new ApiError('forbidden', 'Your role in this workspace does not allow this.');
}

async function findSignedInWorkspace(
  request: NextRequest,
  userId: string,
  resourceId?: string,
): Promise<Workspace | null> {
  const { workspaces, active } = await workspacesFor(request, userId);
  if (!resourceId) return active;
  // A link opens in the workspace it belongs to, whichever one is selected.
  const { rows } = await database().execute<{ id: string | null }>(
    sql`select workspace_of_resource(${resourceId}, ${userId}) as id`,
  );
  return workspaces.find(({ id }) => id === rows[0]?.id) ?? null;
}

/**
 * Finds the workspace a request acts in and checks the person's role there.
 * Null means a visitor with no workspace yet.
 */
export async function findAccess(
  request: NextRequest,
  permission: Permission,
  resourceId?: string,
): Promise<Access | null> {
  // A key wins over a cookie, and a bad one is refused instead of ignored.
  const token = bearerToken(request);
  if (token !== null) {
    const access = await findApiKey(token);
    if (access.permissions.includes(permission)) return access;
    throw new ApiError('forbidden', 'This API key, or the role of its owner, does not allow this.');
  }
  const user = await findUser(request);
  if (user) {
    const workspace = await findSignedInWorkspace(request, user.id, resourceId);
    if (workspace) {
      check(workspace, permission);
      return {
        workspaceId: workspace.id,
        userId: user.id,
        permissions: rolePermissions[workspace.role],
      };
    }
  }
  const guest = await findGuestWorkspace(request);
  return guest ? { workspaceId: guest, userId: null, permissions: guestPermissions } : null;
}

/** Adds what this caller may do, which the stored analysis does not know. */
export const withActions = (
  analysis: Omit<Analysis, 'allowed_actions'>,
  access: Pick<Access, 'permissions'> | null,
): Analysis => ({
  ...analysis,
  allowed_actions: [...(access?.permissions ?? guestPermissions)],
});

/** For one resource. Not having access looks the same as it not existing. */
export async function requireAccess(
  request: NextRequest,
  permission: Permission,
  resourceId: string,
): Promise<Access> {
  const access = await findAccess(request, permission, resourceId);
  if (!access) throw notFound();
  return access;
}

/** For managing a workspace, which only a member can do. */
export async function requireMember(
  request: NextRequest,
  permission: Permission | null,
  workspaceId: string,
) {
  const user = await requireUser(request);
  const workspace = (await listWorkspaces(user.id)).find(({ id }) => id === workspaceId);
  if (!workspace) throw notFound();
  if (permission) check(workspace, permission);
  return { user, workspace };
}
