'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type Analysis,
  isFinished,
  type Refactoring,
  type RefactoringMode,
} from '@tracefold/contracts';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { SeePlans } from '@/features/plans/usage';
import { api } from '@/lib/api-client';
import { jobErrors } from './job-errors';
import { Proposal } from './proposal';
import { useRefactoring } from './queries';

const providerNames = { openai: 'OpenAI', anthropic: 'Anthropic' };
export type AiProvider = keyof typeof providerNames;

const modes: { value: RefactoringMode; label: string; help: string }[] = [
  {
    value: 'minimal',
    label: 'Minimal',
    help: 'Only rewrites that mean the same thing.',
  },
  {
    value: 'idiomatic',
    label: 'Idiomatic',
    help: 'Also suggests changes that depend on how the code is used. Each one is labelled.',
  },
  {
    value: 'assisted',
    label: 'Idiomatic with AI',
    help: 'Also asks a language model for clearer variable names and missing docstrings.',
  },
];

interface OutcomeProps {
  refactoring: Refactoring;
  source: string;
  canDecide: boolean;
}

function Outcome({ refactoring, source, canDecide }: OutcomeProps) {
  if (!isFinished(refactoring.status)) {
    return (
      <Skeleton label="Preparing and checking a proposal">
        <p className="text-sm text-muted">Preparing and checking a proposal</p>
        <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="skeleton h-[55vh] min-h-80" />
          <div className="skeleton h-64" />
        </div>
      </Skeleton>
    );
  }
  if (!refactoring.result) {
    return (
      <Notice tone="error" title="The refactoring did not finish">
        {refactoring.error ? jobErrors[refactoring.error] : 'It was cancelled or took too long.'}
      </Notice>
    );
  }
  const { result } = refactoring;
  return <Proposal {...{ refactoring, result, source, canDecide }} />;
}

interface RefactorSectionProps {
  analysis: Analysis;
  source: string;
  /** Who receives the code in the mode with AI. Without one, the mode is not offered. */
  aiProvider: AiProvider | undefined;
}

export function RefactorSection({ analysis, source, aiProvider }: RefactorSectionProps) {
  const canStart = analysis.allowed_actions.includes('refactoring:create');
  const canDecide = analysis.allowed_actions.includes('refactoring:decide');
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  // In the address, so reloading the page keeps the proposal on screen.
  const refactoringId = useSearchParams().get('refactoring');
  const [mode, setMode] = useState<RefactoringMode>('minimal');
  const refactoring = useRefactoring(refactoringId);
  const start = useMutation({
    mutationFn: () => api.createRefactoring(analysis.id, mode),
    onSuccess: (created) => {
      queryClient.setQueryData(['refactoring', created.id], created);
      router.replace(`${pathname}?refactoring=${created.id}`, { scroll: false });
    },
  });
  const offered = modes.filter(({ value }) => value !== 'assisted' || aiProvider);
  const isWorking =
    start.isPending || (refactoring.data !== undefined && !isFinished(refactoring.data.status));
  const error = start.error ?? refactoring.error;
  if (!canStart && !refactoringId) return null;

  return (
    <section aria-labelledby="refactor">
      <h2 id="refactor" className="text-lg">
        Refactor
      </h2>
      {canStart && (
        <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
          <fieldset className="flex flex-wrap gap-3">
            <legend className="sr-only">Refactoring mode</legend>
            {offered.map(({ value, label, help }) => (
              <label key={value} className="choice flex max-w-sm min-h-11 gap-3 p-4 text-sm">
                <input
                  type="radio"
                  name="mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="mt-1 size-4 shrink-0 accent-accent"
                />
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="block text-muted">
                    {help}
                    {value === 'assisted' &&
                      aiProvider &&
                      ` This sends your code to ${providerNames[aiProvider]}.`}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <Button variant="primary" disabled={isWorking} onClick={() => start.mutate()}>
            {isWorking ? 'Working' : 'Propose changes'}
          </Button>
        </div>
      )}
      <div className="mt-6">
        {error ? (
          <Notice tone="error" title="No proposal could be loaded">
            {error.message}
            <SeePlans after={error} />
          </Notice>
        ) : (
          refactoring.data && (
            <Outcome refactoring={refactoring.data} source={source} canDecide={canDecide} />
          )
        )}
      </div>
    </section>
  );
}
