import { saveCustomRoleSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { deleteCustomRole, saveCustomRole } from '@/server/roles';
import { idParam, parseBody, readJson, route } from '@/server/route';

export const PUT = route('PUT /workspaces/{id}/roles/{id}', async (request, params) => {
  const role = parseBody(saveCustomRoleSchema, await readJson(request));
  const roleId = idParam(params, 'roleId');
  const { user, workspace } = await requireMember(request, 'role:manage', idParam(params));
  return NextResponse.json(await saveCustomRole(workspace.id, user.id, roleId, role));
});

export const DELETE = route('DELETE /workspaces/{id}/roles/{id}', async (request, params) => {
  const roleId = idParam(params, 'roleId');
  const { user, workspace } = await requireMember(request, 'role:manage', idParam(params));
  await deleteCustomRole(workspace.id, user.id, roleId);
  return new NextResponse(null, { status: 204 });
});
