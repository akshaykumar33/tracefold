import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createAnalysisSchema, MAX_SOURCE_BYTES } from './api';
import { languageForFilename } from './languages';
import { openApiDocument } from './openapi';
import { generatedFiles, serialize } from './schemas';
import {
  changeRoleSchema,
  covers,
  grantablePermissionSchema,
  rolePermissions,
  saveCustomRoleSchema,
} from './workspaces';

describe('generated schemas', () => {
  it.each(Object.keys(generatedFiles))('%s matches the Zod source', (name) => {
    const committed = readFileSync(new URL(`../schema/${name}`, import.meta.url), 'utf8');
    expect(committed.replaceAll('\r\n', '\n')).toBe(serialize(generatedFiles[name]));
  });
});

describe('createAnalysisSchema', () => {
  const submit = (source: string, extra: object = {}) =>
    createAnalysisSchema.safeParse({ language: 'python', source, ...extra }).success;

  it('defaults the declaration to unknown rather than assuming human authorship', () => {
    const parsed = createAnalysisSchema.parse({ language: 'python', source: 'x = 1' });
    expect(parsed.declaration).toEqual({ kind: 'unknown' });
  });

  it('measures the size limit in bytes, not characters', () => {
    expect(submit('a'.repeat(MAX_SOURCE_BYTES))).toBe(true);
    expect(submit('a'.repeat(MAX_SOURCE_BYTES + 1))).toBe(false);
    expect(submit('é'.repeat(MAX_SOURCE_BYTES / 2 + 1))).toBe(false);
  });

  it.each(['', ' \n\t ', 'x = "\0"'])('rejects unusable source %j', (source) => {
    expect(submit(source)).toBe(false);
  });

  it('rejects unknown fields so a client cannot smuggle a workspace id', () => {
    expect(submit('x = 1', { workspace_id: 'other' })).toBe(false);
  });

  it('rejects a declared line past the end, for every kind of line ending', () => {
    const upTo = (end_line: number, source: string) =>
      submit(source, { declaration: { kind: 'ranges', ranges: [{ start_line: 1, end_line }] } });
    for (const source of ['a\nb', 'a\r\nb', 'a\rb']) {
      expect(upTo(2, source)).toBe(true);
      expect(upTo(3, source)).toBe(false);
    }
  });

  it('rejects inverted and empty declared ranges', () => {
    const ranges = (value: object[]) =>
      submit('x = 1', { declaration: { kind: 'ranges', ranges: value } });
    expect(ranges([{ start_line: 2, end_line: 1 }])).toBe(false);
    expect(ranges([])).toBe(false);
    expect(ranges([{ start_line: 1, end_line: 1 }])).toBe(true);
  });
});

describe('languageForFilename', () => {
  it.each([
    ['main.py', 'python'],
    ['App.TSX', 'tsx'],
    ['index.d.ts', 'typescript'],
    ['main.go', undefined],
  ])('maps %s to %s', (name, expected) => {
    expect(languageForFilename(name)?.id).toBe(expected);
  });
});

it('gives every operation a unique operationId', () => {
  const text = JSON.stringify(openApiDocument);
  const ids = [...text.matchAll(/"operationId":"(\w+)"/g)].map((match) => match[1]);
  expect(ids.length).toBeGreaterThan(8);
  expect(new Set(ids).size).toBe(ids.length);
});

describe('custom roles', () => {
  const save = (name: string, permissions: string[] = []) =>
    saveCustomRoleSchema.safeParse({ name, permissions });

  it('add what a permission needs, so a role is never half usable', () => {
    expect(save('Auditor', ['refactoring:decide']).data?.permissions).toEqual([
      ...['analysis:read', 'source:read', 'refactoring:decide', 'member:read'],
    ]);
  });

  it.each(['workspace:delete', 'role:manage'])('cannot allow %s', (permission) => {
    expect(save('Auditor', [permission]).success).toBe(false);
  });

  it.each(['owner', 'Administrator', 'CUSTOM', ' Viewer '])('cannot be called %j', (name) => {
    expect(save(name).success).toBe(false);
  });

  it('allow nothing that those who define them lack', () => {
    for (const role of ['owner', 'admin'] as const) {
      expect(covers(rolePermissions[role], grantablePermissionSchema.options)).toBe(true);
    }
  });

  it('are named exactly when the role is custom', () => {
    const custom_role_id = '4faf2db8-e27a-4db8-bf99-30be25ab5a1a';
    const parses = (body: object) => changeRoleSchema.safeParse(body).success;
    expect(parses({ role: 'viewer' })).toBe(true);
    expect(parses({ role: 'custom', custom_role_id })).toBe(true);
    expect(parses({ role: 'custom' })).toBe(false);
    expect(parses({ role: 'viewer', custom_role_id })).toBe(false);
  });
});
