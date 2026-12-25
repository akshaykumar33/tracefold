import type { LineRange } from '@tracefold/contracts';

/** Sorts ranges and joins those that touch or overlap. */
export function mergeRanges(ranges: readonly LineRange[]): LineRange[] {
  const merged: LineRange[] = [];
  for (const range of ranges.toSorted((a, b) => a.start_line - b.start_line)) {
    const last = merged.at(-1);
    if (last && range.start_line <= last.end_line + 1) {
      last.end_line = Math.max(last.end_line, range.end_line);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

export const formatRanges = (ranges: readonly LineRange[]): string =>
  ranges
    .map(({ start_line, end_line }) =>
      start_line === end_line ? `${start_line}` : `${start_line}-${end_line}`,
    )
    .join(', ');

/** Reads "3, 10-24". Returns null if any part is not a line or a range. */
export function parseRanges(text: string): LineRange[] | null {
  const ranges: LineRange[] = [];
  for (const part of text.split(',').map((piece) => piece.trim())) {
    if (part === '') continue;
    const match = /^(\d{1,7})(?:\s*-\s*(\d{1,7}))?$/.exec(part);
    const start = Number(match?.[1]);
    const end = Number(match?.[2] ?? match?.[1]);
    if (!match || start < 1 || end < start) return null;
    ranges.push({ start_line: start, end_line: end });
  }
  return mergeRanges(ranges);
}
