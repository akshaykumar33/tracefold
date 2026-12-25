import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { revokeInvitation } from '@/server/invitations';
import { idParam, route } from '@/server/route';

export const DELETE = route('DELETE /workspaces/{id}/invitations/{id}', async (request, params) => {
  const invitationId = idParam(params, 'invitationId');
  const { user, workspace } = await requireMember(request, 'member:manage', idParam(params));
  await revokeInvitation(workspace.id, user.id, invitationId);
  return new NextResponse(null, { status: 204 });
});
