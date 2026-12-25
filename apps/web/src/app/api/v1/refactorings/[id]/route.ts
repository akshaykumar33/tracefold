import { NextResponse } from 'next/server';
import { getRefactoring } from '@/server/refactorings';
import { idParam, route } from '@/server/route';
import { requireWorkspace } from '@/server/session';

export const GET = route('GET /refactorings/{id}', async (request, params) =>
  NextResponse.json(await getRefactoring(await requireWorkspace(request), idParam(params))),
);
