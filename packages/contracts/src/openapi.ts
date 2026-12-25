import { z } from 'zod';
import {
  analysisListSchema,
  analysisSchema,
  createAnalysisSchema,
  createRefactoringSchema,
  decideRefactoringSchema,
  errorResponseSchema,
  refactoringSchema,
  sourceSchema,
} from './api';
import { languageCapabilitySchema } from './languages';
import { usageSchema } from './plans';
import {
  acceptedInvitationSchema,
  apiKeyListSchema,
  auditEventListSchema,
  changeRoleSchema,
  createApiKeySchema,
  createdApiKeySchema,
  createInvitationSchema,
  customRoleListSchema,
  customRoleSchema,
  invitationListSchema,
  invitationPreviewSchema,
  invitationSchema,
  invitationTokenSchema,
  memberListSchema,
  meSchema,
  saveCustomRoleSchema,
  saveWorkspaceSchema,
  workspaceSchema,
} from './workspaces';

const languageListSchema = z.object({
  data: z.array(languageCapabilitySchema),
  planned: z.array(z.string()),
});

const json = (schema: z.ZodType, io: 'input' | 'output') => {
  const { $schema: _dialect, ...body } = z.toJSONSchema(schema, { io });
  return { 'application/json': { schema: body } };
};

const reply = (description: string, schema?: z.ZodType) => ({
  description,
  ...(schema && { content: json(schema, 'output') }),
});

const errors = (...statuses: number[]) =>
  Object.fromEntries(statuses.map((status) => [status, reply('Error', errorResponseSchema)]));

const body = (schema: z.ZodType) => ({ required: true, content: json(schema, 'input') });

const pathId = (name: string) => ({
  name,
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
});
const idParameter = pathId('id');

const pageParameters = [
  {
    name: 'limit',
    in: 'query',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
  },
  {
    name: 'cursor',
    in: 'query',
    required: false,
    description: 'The `next_cursor` of the previous page.',
    schema: { type: 'string', format: 'uuid' },
  },
];

const idempotencyKey = {
  name: 'Idempotency-Key',
  in: 'header',
  required: false,
  description: 'Repeating a request with the same key within 24 hours returns the first result.',
  schema: { type: 'string', minLength: 8, maxLength: 128 },
};

/** A key is optional, because a browser session works too. */
const withKey = [{ apiKey: [] }, {}];

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Tracefold API',
    version: '1.0.0',
    description:
      'Preview. A request with an API key acts in the workspace of that key. Without one, it acts in the workspace selected in the browser session, or in an anonymous workspace that the first submission creates.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      apiKey: {
        type: 'http',
        scheme: 'bearer',
        description: 'An API key from the workspace page.',
      },
    },
  },
  paths: {
    '/me': {
      get: {
        operationId: 'getMe',
        summary: 'Read who is signed in, and their workspaces',
        responses: { 200: reply('The person, or null for a visitor', meSchema) },
      },
    },
    '/usage': {
      get: {
        operationId: 'getUsage',
        security: withKey,
        summary: 'Read the plan of the current workspace and what is left of it',
        responses: { 200: reply('Usage', usageSchema), ...errors(401, 403) },
      },
    },
    '/workspaces': {
      post: {
        operationId: 'createWorkspace',
        summary: 'Create an organization workspace',
        requestBody: body(saveWorkspaceSchema),
        responses: { 201: reply('Created', workspaceSchema), ...errors(400, 401, 403) },
      },
    },
    '/workspaces/{id}': {
      parameters: [idParameter],
      patch: {
        operationId: 'renameWorkspace',
        summary: 'Rename a workspace',
        requestBody: body(saveWorkspaceSchema),
        responses: { 200: reply('Renamed', workspaceSchema), ...errors(400, 401, 403, 404) },
      },
      delete: {
        operationId: 'deleteWorkspace',
        summary: 'Delete an organization and everything in it',
        responses: { 204: reply('Deleted'), ...errors(401, 403, 404, 409) },
      },
    },
    '/workspaces/{id}/select': {
      parameters: [idParameter],
      post: {
        operationId: 'selectWorkspace',
        summary: 'Make this the current workspace of the browser session',
        responses: { 204: reply('Selected'), ...errors(401, 403, 404) },
      },
    },
    '/workspaces/{id}/members': {
      parameters: [idParameter],
      get: {
        operationId: 'listMembers',
        summary: 'List members',
        responses: { 200: reply('Members', memberListSchema), ...errors(401, 403, 404) },
      },
    },
    '/workspaces/{id}/members/{userId}': {
      parameters: [idParameter, pathId('userId')],
      patch: {
        operationId: 'changeMemberRole',
        summary: 'Change what a member may do',
        requestBody: body(changeRoleSchema),
        responses: { 204: reply('Changed'), ...errors(400, 401, 403, 404, 409) },
      },
      delete: {
        operationId: 'removeMember',
        summary: 'Remove a member, or leave the workspace',
        responses: { 204: reply('Removed'), ...errors(401, 403, 404, 409) },
      },
    },
    '/workspaces/{id}/roles': {
      parameters: [idParameter],
      get: {
        operationId: 'listCustomRoles',
        summary: 'List the roles this workspace defined itself',
        responses: { 200: reply('Roles', customRoleListSchema), ...errors(401, 403, 404) },
      },
      post: {
        operationId: 'createCustomRole',
        summary: 'Define a role. Permissions that the chosen ones need are added',
        requestBody: body(saveCustomRoleSchema),
        responses: { 201: reply('Created', customRoleSchema), ...errors(400, 401, 403, 404, 409) },
      },
    },
    '/workspaces/{id}/roles/{roleId}': {
      parameters: [idParameter, pathId('roleId')],
      put: {
        operationId: 'saveCustomRole',
        summary: 'Change a role, for everyone who has it, at once',
        requestBody: body(saveCustomRoleSchema),
        responses: { 200: reply('Saved', customRoleSchema), ...errors(400, 401, 403, 404, 409) },
      },
      delete: {
        operationId: 'deleteCustomRole',
        summary: 'Delete a role that nobody has',
        responses: { 204: reply('Deleted'), ...errors(401, 403, 404, 409) },
      },
    },
    '/workspaces/{id}/invitations': {
      parameters: [idParameter],
      get: {
        operationId: 'listInvitations',
        summary: 'List pending invitations',
        responses: { 200: reply('Invitations', invitationListSchema), ...errors(401, 403, 404) },
      },
      post: {
        operationId: 'createInvitation',
        summary: 'Invite someone by email. Repeating it replaces the earlier link',
        requestBody: body(createInvitationSchema),
        responses: {
          201: reply('Invited', invitationSchema),
          ...errors(400, 401, 402, 403, 404, 409, 429),
        },
      },
    },
    '/workspaces/{id}/invitations/{invitationId}': {
      parameters: [idParameter, pathId('invitationId')],
      delete: {
        operationId: 'revokeInvitation',
        summary: 'Withdraw a pending invitation',
        responses: { 204: reply('Withdrawn'), ...errors(401, 403, 404) },
      },
    },
    '/workspaces/{id}/api-keys': {
      parameters: [idParameter],
      get: {
        operationId: 'listApiKeys',
        summary: 'List your API keys, or every key if you manage members',
        responses: { 200: reply('Keys', apiKeyListSchema), ...errors(401, 403, 404) },
      },
      post: {
        operationId: 'createApiKey',
        summary: 'Create an API key. This reply is the only one that contains it',
        requestBody: body(createApiKeySchema),
        responses: {
          201: reply('Created', createdApiKeySchema),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },
    '/workspaces/{id}/api-keys/{keyId}': {
      parameters: [idParameter, pathId('keyId')],
      delete: {
        operationId: 'revokeApiKey',
        summary: 'Revoke an API key at once',
        responses: { 204: reply('Revoked'), ...errors(401, 403, 404) },
      },
    },
    '/workspaces/{id}/audit-events': {
      parameters: [idParameter],
      get: {
        operationId: 'listAuditEvents',
        summary: 'List what happened in a workspace, newest first',
        parameters: pageParameters,
        responses: { 200: reply('One page', auditEventListSchema), ...errors(400, 401, 403, 404) },
      },
    },
    '/invitations/preview': {
      post: {
        operationId: 'previewInvitation',
        summary: 'Read what an invitation link offers',
        requestBody: body(invitationTokenSchema),
        responses: { 200: reply('Invitation', invitationPreviewSchema), ...errors(400, 403, 404) },
      },
    },
    '/invitations/accept': {
      post: {
        operationId: 'acceptInvitation',
        summary: 'Join a workspace with an invitation sent to your address',
        requestBody: body(invitationTokenSchema),
        responses: {
          200: reply('Joined', acceptedInvitationSchema),
          ...errors(400, 401, 402, 403, 404),
        },
      },
    },
    '/languages': {
      get: {
        operationId: 'listLanguages',
        summary: 'List supported languages and their capabilities',
        responses: { 200: reply('Capability matrix', languageListSchema) },
      },
    },
    '/analyses': {
      get: {
        operationId: 'listAnalyses',
        security: withKey,
        summary: 'List analyses in the current workspace, newest first',
        parameters: pageParameters,
        responses: { 200: reply('One page', analysisListSchema), ...errors(400, 401, 403) },
      },
      post: {
        operationId: 'createAnalysis',
        security: withKey,
        summary: 'Submit source code for static analysis',
        parameters: [idempotencyKey],
        requestBody: body(createAnalysisSchema),
        responses: {
          202: reply('Accepted; poll the analysis until it finishes', analysisSchema),
          ...errors(400, 401, 402, 403, 409, 413, 422, 429, 503),
        },
      },
    },
    '/analyses/{id}': {
      parameters: [idParameter],
      get: {
        operationId: 'getAnalysis',
        security: withKey,
        summary: 'Read the status and report of an analysis',
        responses: { 200: reply('Analysis', analysisSchema), ...errors(401, 403, 404) },
      },
    },
    '/analyses/{id}/cancel': {
      parameters: [idParameter],
      post: {
        operationId: 'cancelAnalysis',
        security: withKey,
        summary: 'Cancel an analysis that has not finished',
        responses: { 200: reply('Analysis', analysisSchema), ...errors(401, 403, 404, 409) },
      },
    },
    '/analyses/{id}/source': {
      parameters: [idParameter],
      get: {
        operationId: 'getAnalysisSource',
        security: withKey,
        summary: 'Read the submitted source while it is retained',
        responses: { 200: reply('Source', sourceSchema), ...errors(401, 403, 404, 410) },
      },
      delete: {
        operationId: 'deleteAnalysisSource',
        security: withKey,
        summary: 'Erase the submitted source and every refactored copy of it',
        responses: { 204: reply('Erased, or already gone'), ...errors(401, 403, 404) },
      },
    },
    '/analyses/{id}/refactorings': {
      parameters: [idParameter],
      post: {
        operationId: 'createRefactoring',
        security: withKey,
        summary: 'Propose a behavior-preserving refactoring',
        parameters: [idempotencyKey],
        requestBody: body(createRefactoringSchema),
        responses: {
          202: reply('Accepted; poll the refactoring until it finishes', refactoringSchema),
          ...errors(400, 401, 402, 403, 404, 409, 410, 422, 429, 503),
        },
      },
    },
    '/refactorings/{id}': {
      parameters: [idParameter],
      get: {
        operationId: 'getRefactoring',
        security: withKey,
        summary: 'Read the status, checks and proposed output',
        responses: { 200: reply('Refactoring', refactoringSchema), ...errors(401, 403, 404) },
      },
    },
    '/refactorings/{id}/decision': {
      parameters: [idParameter],
      post: {
        operationId: 'decideRefactoring',
        security: withKey,
        summary: 'Accept or reject a proposed refactoring',
        requestBody: body(decideRefactoringSchema),
        responses: {
          200: reply('Refactoring', refactoringSchema),
          ...errors(400, 401, 403, 404, 409),
        },
      },
    },
  },
};
