import { NextResponse } from 'next/server';
import { findAccess } from '@/server/access';
import { route } from '@/server/route';
import { newVisitorUsage, readUsage } from '@/server/usage';

export const GET = route('GET /usage', async (request) => {
  const access = await findAccess(request, 'member:read');
  return NextResponse.json(access ? await readUsage(access.workspaceId) : newVisitorUsage());
});
