import type { Me } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { refuseApiKey, workspacesFor } from '@/server/access';
import { auth } from '@/server/auth';
import { route } from '@/server/route';

export const GET = route('GET /me', async (request) => {
  refuseApiKey(request);
  // Unlike other requests this one extends an ageing session, so pass on the
  // renewed cookie.
  const { headers, response: session } = await auth().api.getSession({
    headers: request.headers,
    returnHeaders: true,
  });
  let me: Me = { user: null, workspaces: [], active_workspace_id: null };
  if (session) {
    const { id, name, email, twoFactorEnabled } = session.user;
    const { workspaces, active } = await workspacesFor(request, id);
    me = {
      user: { id, name, email, two_factor_enabled: twoFactorEnabled ?? false },
      workspaces,
      active_workspace_id: active.id,
    };
  }
  const response = NextResponse.json(me);
  for (const cookie of headers.getSetCookie()) response.headers.append('Set-Cookie', cookie);
  return response;
});
