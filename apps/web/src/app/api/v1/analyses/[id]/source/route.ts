import { NextResponse } from 'next/server';
import { requireAccess } from '@/server/access';
import { eraseSource, getSource } from '@/server/analyses';
import { idParam, route } from '@/server/route';

export const GET = route('GET /analyses/{id}/source', async (request, params) => {
  const id = idParam(params);
  const { workspaceId } = await requireAccess(request, 'source:read', id);
  const source = await getSource(workspaceId, id);
  return NextResponse.json({ source });
});

export const DELETE = route('DELETE /analyses/{id}/source', async (request, params) => {
  const id = idParam(params);
  await eraseSource(await requireAccess(request, 'source:erase', id), id);
  return new NextResponse(null, { status: 204 });
});
