import { pageQuerySchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { listEvents } from '@/server/audit';
import { idParam, parseQuery, route } from '@/server/route';

export const GET = route('GET /workspaces/{id}/audit-events', async (request, params) => {
  const page = parseQuery(pageQuerySchema, request);
  const { workspace } = await requireMember(request, 'audit:read', idParam(params));
  return NextResponse.json(await listEvents(workspace.id, page));
});
