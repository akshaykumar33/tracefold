import { createInvitationSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { createInvitation, listInvitations } from '@/server/invitations';
import { limitEmailsTo } from '@/server/rate-limit';
import { idParam, parseBody, readJson, route } from '@/server/route';

export const GET = route('GET /workspaces/{id}/invitations', async (request, params) => {
  const { workspace } = await requireMember(request, 'member:manage', idParam(params));
  return NextResponse.json({ data: await listInvitations(workspace.id) });
});

export const POST = route('POST /workspaces/{id}/invitations', async (request, params) => {
  const invitation = parseBody(createInvitationSchema, await readJson(request));
  const { user, workspace } = await requireMember(request, 'member:manage', idParam(params));
  await limitEmailsTo(invitation.email);
  return NextResponse.json(await createInvitation(workspace, user.id, invitation), { status: 201 });
});
