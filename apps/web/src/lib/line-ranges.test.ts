import { expect, it } from 'vitest';
import { formatRanges, mergeRanges, parseRanges } from './line-ranges';

const range = (start_line: number, end_line = start_line) => ({ start_line, end_line });

it.each([
  ['3, 10-24', [range(3), range(10, 24)]],
  [' 5 - 6 ,, 1', [range(1), range(5, 6)]],
  ['1-4, 3-8, 9', [range(1, 9)]],
  ['', []],
])('reads %j', (text, expected) => {
  expect(parseRanges(text)).toEqual(expected);
});

it.each(['0', '5-2', 'a', '1;2', '-3', '1-2-3', '1.5', '99999999'])('refuses %j', (text) => {
  expect(parseRanges(text)).toBeNull();
});

it('merges without changing its input', () => {
  const input = [range(1, 2), range(2, 5)];
  expect(mergeRanges(input)).toEqual([range(1, 5)]);
  expect(input).toEqual([range(1, 2), range(2, 5)]);
});

it('writes what it reads', () => {
  expect(formatRanges(parseRanges('7,1-3') ?? [])).toBe('1-3, 7');
});
