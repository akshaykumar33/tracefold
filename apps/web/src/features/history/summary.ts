import { type AnalysisSummary, isFinished, languages } from '@tracefold/contracts';

export const labelOf = (id: string) =>
  languages.find((language) => language.id === id)?.label ?? id;
export const extensionOf = (id: string) =>
  languages.find((language) => language.id === id)?.extensions[0]?.slice(1);
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function outcome({ status, total_lines, findings }: AnalysisSummary): string {
  if (!isFinished(status)) return 'In progress';
  if (status === 'CANCELLED') return 'Cancelled';
  if (status !== 'SUCCEEDED') return 'Did not finish';
  return `${plural(total_lines ?? 0, 'line')}${findings ? '' : ', no findings'}`;
}
