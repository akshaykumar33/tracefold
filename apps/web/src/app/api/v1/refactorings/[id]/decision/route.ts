import { decideRefactoringSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireAccess } from '@/server/access';
import { decideRefactoring } from '@/server/refactorings';
import { idParam, parseBody, readJson, route } from '@/server/route';

export const POST = route('POST /refactorings/{id}/decision', async (request, params) => {
  const id = idParam(params);
  const { decision } = parseBody(decideRefactoringSchema, await readJson(request));
  const { workspaceId } = await requireAccess(request, 'refactoring:decide', id);
  return NextResponse.json(await decideRefactoring(workspaceId, id, decision));
});
