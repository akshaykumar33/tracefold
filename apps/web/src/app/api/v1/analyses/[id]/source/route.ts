import { NextResponse } from 'next/server';
import { eraseSource, getSource } from '@/server/analyses';
import { idParam, route } from '@/server/route';
import { requireWorkspace } from '@/server/session';

export const GET = route('GET /analyses/{id}/source', async (request, params) => {
  const source = await getSource(await requireWorkspace(request), idParam(params));
  return NextResponse.json({ source });
});

export const DELETE = route('DELETE /analyses/{id}/source', async (request, params) => {
  await eraseSource(await requireWorkspace(request), idParam(params));
  return new NextResponse(null, { status: 204 });
});
