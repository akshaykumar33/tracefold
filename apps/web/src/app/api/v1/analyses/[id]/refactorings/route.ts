import { createRefactoringSchema } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { requireAccess } from '@/server/access';
import { limitSubmissions } from '@/server/rate-limit';
import { createRefactoring } from '@/server/refactorings';
import { idempotencyKey, idParam, parseBody, readJson, route } from '@/server/route';

export const POST = route('POST /analyses/{id}/refactorings', async (request, params) => {
  const key = idempotencyKey(request);
  const analysisId = idParam(params);
  const { mode } = parseBody(createRefactoringSchema, await readJson(request));
  const { workspaceId } = await requireAccess(request, 'refactoring:create', analysisId);
  await limitSubmissions(request);
  const refactoring = await createRefactoring(workspaceId, analysisId, mode, key);
  return NextResponse.json(refactoring, {
    status: 202,
    headers: { Location: `/api/v1/refactorings/${refactoring.id}` },
  });
});
