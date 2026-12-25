import { createApiKeySchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/access';
import { createApiKey, listApiKeys } from '@/server/api-keys';
import { idParam, parseBody, readJson, route } from '@/server/route';

export const GET = route('GET /workspaces/{id}/api-keys', async (request, params) => {
  const { user, workspace } = await requireMember(request, null, idParam(params));
  return NextResponse.json({ data: await listApiKeys(workspace, user.id) });
});

export const POST = route('POST /workspaces/{id}/api-keys', async (request, params) => {
  const key = parseBody(createApiKeySchema, await readJson(request));
  const { user, workspace } = await requireMember(request, 'api_key:create', idParam(params));
  return NextResponse.json(await createApiKey(workspace, user, key), { status: 201 });
});
