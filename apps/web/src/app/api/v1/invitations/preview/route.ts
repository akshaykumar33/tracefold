import { invitationTokenSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { previewInvitation } from '@/server/invitations';
import { parseBody, readJson, route } from '@/server/route';

export const POST = route('POST /invitations/preview', async (request) => {
  const { token } = parseBody(invitationTokenSchema, await readJson(request));
  return NextResponse.json(await previewInvitation(token));
});
