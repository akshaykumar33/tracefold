import { expect, it } from 'vitest';
import { matchCommands } from './commands';

const commands = [
  { label: 'Account settings', kind: 'Page', run: () => {} },
  { label: 'Switch to Night Shift', kind: 'Workspace', run: () => {} },
  { label: 'Use the dark theme', kind: 'Theme', run: () => {} },
];
const find = (query: string) => matchCommands(commands, query).map(({ label }) => label);

it.each([
  ['', commands.map(({ label }) => label)],
  ['ACC', ['Account settings']],
  ['shift night', ['Switch to Night Shift']],
  ['  dark ', ['Use the dark theme']],
  ['ark', []],
  ['account theme', []],
])('finds commands for %j', (query, expected) => {
  expect(find(query)).toEqual(expected);
});
