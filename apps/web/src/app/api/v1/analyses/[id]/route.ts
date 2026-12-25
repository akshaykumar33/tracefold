import { NextResponse } from 'next/server';
import { getAnalysis } from '@/server/analyses';
import { idParam, route } from '@/server/route';
import { requireWorkspace } from '@/server/session';

export const GET = route('GET /analyses/{id}', async (request, params) =>
  NextResponse.json(await getAnalysis(await requireWorkspace(request), idParam(params))),
);
