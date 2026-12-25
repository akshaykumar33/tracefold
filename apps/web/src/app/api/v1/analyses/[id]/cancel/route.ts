import { NextResponse } from 'next/server';
import { requireAccess, withActions } from '@/server/access';
import { cancelAnalysis } from '@/server/analyses';
import { idParam, route } from '@/server/route';

export const POST = route('POST /analyses/{id}/cancel', async (request, params) => {
  const id = idParam(params);
  const access = await requireAccess(request, 'analysis:create', id);
  return NextResponse.json(withActions(await cancelAnalysis(access.workspaceId, id), access));
});
