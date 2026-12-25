import { NextResponse } from 'next/server';
import { requireAccess } from '@/server/access';
import { getAnalysis } from '@/server/analyses';
import { idParam, route } from '@/server/route';

export const GET = route('GET /analyses/{id}', async (request, params) => {
  const id = idParam(params);
  const { workspaceId } = await requireAccess(request, 'analysis:read', id);
  return NextResponse.json(await getAnalysis(workspaceId, id));
});
