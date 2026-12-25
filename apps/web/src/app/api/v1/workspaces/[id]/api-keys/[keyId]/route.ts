import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { revokeApiKey } from '@/server/api-keys';
import { idParam, route } from '@/server/route';

export const DELETE = route('DELETE /workspaces/{id}/api-keys/{id}', async (request, params) => {
  const keyId = idParam(params, 'keyId');
  const { user, workspace } = await requireMember(request, null, idParam(params));
  await revokeApiKey(workspace, user.id, keyId);
  return new NextResponse(null, { status: 204 });
});
