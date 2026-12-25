'use client';

import { type Analysis, isFinished, type Refactoring } from '@tracefold/contracts';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

const QUICK_POLLS = 20;

/** Most jobs finish within a second; one that does not is checked less often. */
const pollUntilFinished = (query: {
  state: { data: Analysis | Refactoring | undefined; dataUpdateCount: number };
}) => {
  const { data, dataUpdateCount } = query.state;
  if (!data || isFinished(data.status)) return false;
  return dataUpdateCount < QUICK_POLLS ? 400 : 2_500;
};

export const useAnalysis = (id: string) =>
  useQuery({
    queryKey: ['analysis', id],
    queryFn: () => api.analysis(id),
    refetchInterval: pollUntilFinished,
  });

export const useSource = (id: string, isAvailable: boolean) =>
  useQuery({
    queryKey: ['source', id],
    queryFn: () => api.source(id),
    enabled: isAvailable,
    staleTime: Infinity,
  });

export const useRefactoring = (id: string | null) =>
  useQuery({
    queryKey: ['refactoring', id],
    queryFn: () => api.refactoring(id ?? ''),
    enabled: id !== null,
    refetchInterval: pollUntilFinished,
  });
