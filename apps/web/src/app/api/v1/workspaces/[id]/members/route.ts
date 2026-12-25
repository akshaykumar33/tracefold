import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { idParam, route } from '@/server/route';
import { listMembers } from '@/server/workspaces';

export const GET = route('GET /workspaces/{id}/members', async (request, params) => {
  const { workspace } = await requireMember(request, 'member:read', idParam(params));
  return NextResponse.json({ data: await listMembers(workspace.id) });
});
