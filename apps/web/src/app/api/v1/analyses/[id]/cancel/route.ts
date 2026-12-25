import { NextResponse } from 'next/server';
import { requireAccess } from '@/server/access';
import { cancelAnalysis } from '@/server/analyses';
import { idParam, route } from '@/server/route';

export const POST = route('POST /analyses/{id}/cancel', async (request, params) => {
  const id = idParam(params);
  const { workspaceId } = await requireAccess(request, 'analysis:create', id);
  return NextResponse.json(await cancelAnalysis(workspaceId, id));
});
