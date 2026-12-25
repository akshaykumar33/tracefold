import { saveWorkspaceSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { idParam, parseBody, readJson, route } from '@/server/route';
import { deleteWorkspace, renameWorkspace } from '@/server/workspaces';

export const PATCH = route('PATCH /workspaces/{id}', async (request, params) => {
  const { name } = parseBody(saveWorkspaceSchema, await readJson(request));
  const { user, workspace } = await requireMember(request, 'workspace:update', idParam(params));
  return NextResponse.json(await renameWorkspace(workspace, user.id, name));
});

export const DELETE = route('DELETE /workspaces/{id}', async (request, params) => {
  const { workspace } = await requireMember(request, 'workspace:delete', idParam(params));
  await deleteWorkspace(workspace);
  return new NextResponse(null, { status: 204 });
});
