import { NextResponse } from 'next/server';
import { cancelAnalysis } from '@/server/analyses';
import { idParam, route } from '@/server/route';
import { requireWorkspace } from '@/server/session';

export const POST = route('POST /analyses/{id}/cancel', async (request, params) =>
  NextResponse.json(await cancelAnalysis(await requireWorkspace(request), idParam(params))),
);
