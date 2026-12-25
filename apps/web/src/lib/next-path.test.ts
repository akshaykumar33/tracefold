import { expect, it } from 'vitest';
import { safeNextPath } from './next-path';

it.each(['/analyze', '/analyses/1?refactoring=2'])('keeps %s', (path) => {
  expect(safeNextPath(path)).toBe(path);
});

it.each([
  ...[null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example'],
  ...['javascript:alert(1)', '\\\\evil.example', '/%'],
])('never leaves the site for %j', (path) => {
  expect(safeNextPath(path)).toMatch(/^\/[\w%]/);
});
