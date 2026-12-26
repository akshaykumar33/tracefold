import { expect, it } from 'vitest';
import { markTyped, matchCommands } from './commands';

const commands = [
  { id: 'account', label: 'Account settings', kind: 'Pages', keywords: 'profile theme' },
  { id: 'night', label: 'Switch to Night Shift', kind: 'Workspaces' },
  { id: 'dark', label: 'Use the dark theme', kind: 'Theme', keywords: 'night' },
  { id: 'invite', label: 'Invite someone', kind: 'Settings', isDeep: true },
];
const find = (query: string, recent?: string[]) =>
  matchCommands(commands, query, recent).map(({ id }) => id);

it.each([
  ['', ['account', 'night', 'dark']],
  ['ACC', ['account']],
  ['shift night', ['night']],
  ['  dark ', ['dark']],
  ['ark', []],
  ['inv', ['invite']],
  ['profile', ['account']],
])('finds commands for %j', (query, expected) => {
  expect(find(query)).toEqual(expected);
});

it('puts names before related words', () => {
  expect(find('theme')).toEqual(['dark', 'account']);
});

it('starts with what was used last, and drops what no longer exists', () => {
  expect(find('', ['invite', 'gone', 'dark'])).toEqual(['invite', 'dark', 'account', 'night']);
  expect(find('acc', ['dark'])).toEqual(['account']);
});

it('marks the typed start of each word', () => {
  expect(markTyped('Use the dark theme', 'da the')).toEqual([
    { text: 'Use', isTyped: false },
    { text: ' ', isTyped: false },
    { text: 'the', isTyped: true },
    { text: ' ', isTyped: false },
    { text: 'da', isTyped: true },
    { text: 'rk', isTyped: false },
    { text: ' ', isTyped: false },
    { text: 'the', isTyped: true },
    { text: 'me', isTyped: false },
  ]);
});
