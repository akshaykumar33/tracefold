import { invitationTokenSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireUser } from '@/server/access';
import { acceptInvitation } from '@/server/invitations';
import { parseBody, readJson, route } from '@/server/route';

export const POST = route('POST /invitations/accept', async (request) => {
  const { token } = parseBody(invitationTokenSchema, await readJson(request));
  return NextResponse.json(await acceptInvitation(token, await requireUser(request)));
});
