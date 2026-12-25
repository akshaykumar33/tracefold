import { z } from 'zod';
import {
  analysisSchema,
  createAnalysisSchema,
  createRefactoringSchema,
  decideRefactoringSchema,
  errorResponseSchema,
  refactoringSchema,
  sourceSchema,
} from './api';
import { languageCapabilitySchema } from './languages';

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

const idParameter = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

const idempotencyKey = {
  name: 'Idempotency-Key',
  in: 'header',
  required: false,
  description: 'Repeating a request with the same key within 24 hours returns the first result.',
  schema: { type: 'string', minLength: 8, maxLength: 128 },
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Tracefold API',
    version: '1.0.0',
    description:
      'Preview. Requests are scoped to an anonymous session cookie that is set by the first submission. API keys are not available yet.',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/languages': {
      get: {
        operationId: 'listLanguages',
        summary: 'List supported languages and their capabilities',
        responses: { 200: reply('Capability matrix', languageListSchema) },
      },
    },
    '/analyses': {
      post: {
        operationId: 'createAnalysis',
        summary: 'Submit source code for static analysis',
        parameters: [idempotencyKey],
        requestBody: body(createAnalysisSchema),
        responses: {
          202: reply('Accepted; poll the analysis until it finishes', analysisSchema),
          ...errors(400, 403, 409, 413, 422, 429, 503),
        },
      },
    },
    '/analyses/{id}': {
      parameters: [idParameter],
      get: {
        operationId: 'getAnalysis',
        summary: 'Read the status and report of an analysis',
        responses: { 200: reply('Analysis', analysisSchema), ...errors(404) },
      },
    },
    '/analyses/{id}/cancel': {
      parameters: [idParameter],
      post: {
        operationId: 'cancelAnalysis',
        summary: 'Cancel an analysis that has not finished',
        responses: { 200: reply('Analysis', analysisSchema), ...errors(403, 404, 409) },
      },
    },
    '/analyses/{id}/source': {
      parameters: [idParameter],
      get: {
        operationId: 'getAnalysisSource',
        summary: 'Read the submitted source while it is retained',
        responses: { 200: reply('Source', sourceSchema), ...errors(404, 410) },
      },
      delete: {
        operationId: 'deleteAnalysisSource',
        summary: 'Erase the submitted source and every refactored copy of it',
        responses: { 204: reply('Erased, or already gone'), ...errors(403, 404) },
      },
    },
    '/analyses/{id}/refactorings': {
      parameters: [idParameter],
      post: {
        operationId: 'createRefactoring',
        summary: 'Propose a behavior-preserving refactoring',
        parameters: [idempotencyKey],
        requestBody: body(createRefactoringSchema),
        responses: {
          202: reply('Accepted; poll the refactoring until it finishes', refactoringSchema),
          ...errors(400, 403, 404, 409, 410, 422, 429, 503),
        },
      },
    },
    '/refactorings/{id}': {
      parameters: [idParameter],
      get: {
        operationId: 'getRefactoring',
        summary: 'Read the status, checks and proposed output',
        responses: { 200: reply('Refactoring', refactoringSchema), ...errors(404) },
      },
    },
    '/refactorings/{id}/decision': {
      parameters: [idParameter],
      post: {
        operationId: 'decideRefactoring',
        summary: 'Accept or reject a proposed refactoring',
        requestBody: body(decideRefactoringSchema),
        responses: { 200: reply('Refactoring', refactoringSchema), ...errors(400, 403, 404, 409) },
      },
    },
  },
};
