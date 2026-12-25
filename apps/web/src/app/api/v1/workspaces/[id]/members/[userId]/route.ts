import { changeRoleSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { idParam, parseBody, readJson, route } from '@/server/route';
import { changeRole, removeMember } from '@/server/workspaces';

export const PATCH = route('PATCH /workspaces/{id}/members/{userId}', async (request, params) => {
  const { role } = parseBody(changeRoleSchema, await readJson(request));
  const userId = idParam(params, 'userId');
  const { user, workspace } = await requireMember(request, 'member:manage', idParam(params));
  await changeRole({ workspace, actorId: user.id, userId }, role);
  return new NextResponse(null, { status: 204 });
});

export const DELETE = route('DELETE /workspaces/{id}/members/{userId}', async (request, params) => {
  const userId = idParam(params, 'userId');
  const workspaceId = idParam(params);
  // Anyone may leave. Removing someone else needs permission.
  const { user } = await requireMember(request, null, workspaceId);
  const permission = user.id === userId ? null : 'member:manage';
  const { workspace } = await requireMember(request, permission, workspaceId);
  await removeMember({ workspace, actorId: user.id, userId });
  return new NextResponse(null, { status: 204 });
});
