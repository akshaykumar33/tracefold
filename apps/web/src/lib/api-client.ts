import {
  type Analysis,
  type AnalysisList,
  type ApiKey,
  type AuditEventList,
  type CreateAnalysis,
  type CreateApiKey,
  type ChangeRole,
  type CreatedApiKey,
  type CustomRole,
  type SaveCustomRole,
  type ErrorCode,
  type CreateInvitation,
  errorResponseSchema,
  type Invitation,
  type InvitationPreview,
  type Me,
  type Member,
  type Refactoring,
  type RefactoringMode,
  type Usage,
  type Workspace,
} from '@tracefold/contracts';

export class RequestError extends Error {
  constructor(
    readonly code: ErrorCode | 'network',
    message: string,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

async function send(method: string, path: string, body?: unknown, key?: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(key && { 'Idempotency-Key': key }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new RequestError('network', 'Could not reach Tracefold. Check your connection.');
  }
  if (response.ok) return response;
  const parsed = errorResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) {
    throw new RequestError('internal_error', 'Something went wrong on our side. Try again.');
  }
  const { code, message, issues } = parsed.data.error;
  throw new RequestError(code, issues?.[0]?.message ?? message);
}

const ok = async (response: Promise<Response>): Promise<void> => {
  await response;
};

const json = async <T>(response: Promise<Response>): Promise<T> =>
  (await (await response).json()) as T;

export const api = {
  /** Pass the same key when retrying, so a lost reply cannot submit twice. */
  createAnalysis: (submission: CreateAnalysis, key: string) =>
    json<Analysis>(send('POST', '/analyses', submission, key)),
  analysis: (id: string) => json<Analysis>(send('GET', `/analyses/${id}`)),
  cancelAnalysis: (id: string) => json<Analysis>(send('POST', `/analyses/${id}/cancel`)),
  source: async (id: string) =>
    (await json<{ source: string }>(send('GET', `/analyses/${id}/source`))).source,
  eraseSource: (id: string) => ok(send('DELETE', `/analyses/${id}/source`)),
  createRefactoring: (analysisId: string, mode: RefactoringMode) =>
    json<Refactoring>(send('POST', `/analyses/${analysisId}/refactorings`, { mode })),
  refactoring: (id: string) => json<Refactoring>(send('GET', `/refactorings/${id}`)),
  decide: (id: string, decision: 'accepted' | 'rejected') =>
    json<Refactoring>(send('POST', `/refactorings/${id}/decision`, { decision })),

  analyses: (cursor: string | null) =>
    json<AnalysisList>(send('GET', `/analyses${cursor ? `?cursor=${cursor}` : ''}`)),
  usage: () => json<Usage>(send('GET', '/usage')),
  me: () => json<Me>(send('GET', '/me')),
  createWorkspace: (name: string) => json<Workspace>(send('POST', '/workspaces', { name })),
  renameWorkspace: (id: string, name: string) =>
    json<Workspace>(send('PATCH', `/workspaces/${id}`, { name })),
  deleteWorkspace: (id: string) => ok(send('DELETE', `/workspaces/${id}`)),
  selectWorkspace: (id: string) => ok(send('POST', `/workspaces/${id}/select`)),
  members: async (id: string) =>
    (await json<{ data: Member[] }>(send('GET', `/workspaces/${id}/members`))).data,
  changeRole: (id: string, userId: string, role: ChangeRole) =>
    ok(send('PATCH', `/workspaces/${id}/members/${userId}`, role)),
  removeMember: (id: string, userId: string) =>
    ok(send('DELETE', `/workspaces/${id}/members/${userId}`)),
  invitations: async (id: string) =>
    (await json<{ data: Invitation[] }>(send('GET', `/workspaces/${id}/invitations`))).data,
  invite: (id: string, invitation: CreateInvitation) =>
    json<Invitation>(send('POST', `/workspaces/${id}/invitations`, invitation)),
  revokeInvitation: (id: string, invitationId: string) =>
    ok(send('DELETE', `/workspaces/${id}/invitations/${invitationId}`)),
  customRoles: async (id: string) =>
    (await json<{ data: CustomRole[] }>(send('GET', `/workspaces/${id}/roles`))).data,
  createCustomRole: (id: string, role: SaveCustomRole) =>
    json<CustomRole>(send('POST', `/workspaces/${id}/roles`, role)),
  saveCustomRole: (id: string, roleId: string, role: SaveCustomRole) =>
    json<CustomRole>(send('PUT', `/workspaces/${id}/roles/${roleId}`, role)),
  deleteCustomRole: (id: string, roleId: string) =>
    ok(send('DELETE', `/workspaces/${id}/roles/${roleId}`)),
  apiKeys: async (id: string) =>
    (await json<{ data: ApiKey[] }>(send('GET', `/workspaces/${id}/api-keys`))).data,
  createApiKey: (id: string, key: CreateApiKey) =>
    json<CreatedApiKey>(send('POST', `/workspaces/${id}/api-keys`, key)),
  revokeApiKey: (id: string, keyId: string) =>
    ok(send('DELETE', `/workspaces/${id}/api-keys/${keyId}`)),
  auditEvents: (id: string, cursor: string | null) =>
    json<AuditEventList>(
      send('GET', `/workspaces/${id}/audit-events${cursor ? `?cursor=${cursor}` : ''}`),
    ),
  previewInvitation: (token: string) =>
    json<InvitationPreview>(send('POST', '/invitations/preview', { token })),
  acceptInvitation: (token: string) =>
    json<{ workspace_id: string }>(send('POST', '/invitations/accept', { token })),
};
