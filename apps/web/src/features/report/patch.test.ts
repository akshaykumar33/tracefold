import { applyPatch } from 'diff';
import { describe, expect, it } from 'vitest';
import { createPatch } from './patch';

const lines = Array.from({ length: 12 }, (_, index) => `line_${index} = ${index}`);

describe('createPatch', () => {
  it('writes a unified diff with only the lines around a change', () => {
    const original = `${lines.join('\n')}\n`;
    const patch = createPatch(original, original.replace('line_9 = 9', 'line_9 = 10'));
    expect(patch).toBe(
      [
        '--- a/source.py',
        '+++ b/source.py',
        '@@ -7,6 +7,6 @@',
        ' line_6 = 6',
        ' line_7 = 7',
        ' line_8 = 8',
        '-line_9 = 9',
        '+line_9 = 10',
        ' line_10 = 10',
        ' line_11 = 11',
        '',
      ].join('\n'),
    );
  });

  it.each([
    ['no newline at the end', 'a = 1\nb = 2', 'a = 1\nb = 3'],
    ['a newline added at the end', 'a = 1', 'a = 1\n'],
    ['Windows line endings', 'a = 1\r\nb = 2\r\n', 'a = 1\r\nb = 3\r\n'],
    ['lines that look like a header', '-- a\n++ b\n', '-- a\n++ c\n'],
    ['text outside ASCII', 'naam = "é"\n', 'naam = "日本"\n'],
  ])('can be applied to code with %s', (_, original, output) => {
    expect(applyPatch(original, createPatch(original, output))).toBe(output);
  });
});
