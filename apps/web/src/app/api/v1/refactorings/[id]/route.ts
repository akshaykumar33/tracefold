import { NextResponse } from 'next/server';
import { requireAccess } from '@/server/access';
import { getRefactoring } from '@/server/refactorings';
import { idParam, route } from '@/server/route';

export const GET = route('GET /refactorings/{id}', async (request, params) => {
  const id = idParam(params);
  const { workspaceId } = await requireAccess(request, 'source:read', id);
  return NextResponse.json(await getRefactoring(workspaceId, id));
});
