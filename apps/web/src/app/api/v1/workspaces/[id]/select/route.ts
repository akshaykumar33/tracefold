import { NextResponse } from 'next/server';
import { requireMember, WORKSPACE_COOKIE } from '@/server/access';
import { idParam, route } from '@/server/route';
import { isSecure } from '@/server/session';

/** Remembers the choice in this browser. Membership is checked on every use. */
export const POST = route('POST /workspaces/{id}/select', async (request, params) => {
  const { workspace } = await requireMember(request, null, idParam(params));
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(WORKSPACE_COOKIE, workspace.id, {
    httpOnly: true,
    secure: isSecure(),
    sameSite: 'lax',
    path: '/',
    maxAge: 365 * 24 * 3_600,
  });
  return response;
});
