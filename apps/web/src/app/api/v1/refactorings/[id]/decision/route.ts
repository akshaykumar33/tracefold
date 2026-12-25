import { decideRefactoringSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { decideRefactoring } from '@/server/refactorings';
import { idParam, parseBody, readJson, route } from '@/server/route';
import { requireWorkspace } from '@/server/session';

export const POST = route('POST /refactorings/{id}/decision', async (request, params) => {
  const id = idParam(params);
  const { decision } = parseBody(decideRefactoringSchema, await readJson(request));
  return NextResponse.json(await decideRefactoring(await requireWorkspace(request), id, decision));
});
