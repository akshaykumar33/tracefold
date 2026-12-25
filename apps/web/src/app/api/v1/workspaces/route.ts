import { saveWorkspaceSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireUser } from '@/server/access';
import { parseBody, readJson, route } from '@/server/route';
import { createOrganization } from '@/server/workspaces';

export const POST = route('POST /workspaces', async (request) => {
  const { name } = parseBody(saveWorkspaceSchema, await readJson(request));
  const user = await requireUser(request);
  return NextResponse.json(await createOrganization(user.id, name), { status: 201 });
});
