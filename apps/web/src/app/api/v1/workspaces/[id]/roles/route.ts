import { saveCustomRoleSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { createCustomRole, listCustomRoles } from '@/server/roles';
import { idParam, parseBody, readJson, route } from '@/server/route';

export const GET = route('GET /workspaces/{id}/roles', async (request, params) => {
  const { workspace } = await requireMember(request, 'member:read', idParam(params));
  return NextResponse.json({ data: await listCustomRoles(workspace.id) });
});

export const POST = route('POST /workspaces/{id}/roles', async (request, params) => {
  const role = parseBody(saveCustomRoleSchema, await readJson(request));
  const { user, workspace } = await requireMember(request, 'role:manage', idParam(params));
  return NextResponse.json(await createCustomRole(workspace, user.id, role), { status: 201 });
});
