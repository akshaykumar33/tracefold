'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type Refactoring,
  type RefactoringResult,
  transformationRules,
  type VerificationCheck,
} from '@tracefold/contracts';
import { Check, Copy, Download, Minus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/button';
import { DiffViewer } from '@/components/editors';
import { Notice } from '@/components/notice';
import { api } from '@/lib/api-client';

const checks: Record<VerificationCheck['check'], string> = {
  syntax: 'The result parses as Python',
  structure: 'Nothing changed apart from the edits listed',
  comments: 'Every comment is still there',
  types: 'Type checking',
  tests: 'Your tests',
  differential: 'Running both versions to compare results',
};

const outcomes = {
  passed: { icon: Check, label: 'Passed', color: 'text-success' },
  failed: { icon: X, label: 'Failed', color: 'text-danger' },
  not_run: { icon: Minus, label: 'Not run', color: 'text-muted' },
};

function Checks({ result }: { result: RefactoringResult }) {
  return (
    <section aria-labelledby="checks">
      <h3 id="checks" className="font-semibold">
        What was checked
      </h3>
      <ul className="mt-3 grid gap-2 text-sm">
        {result.checks.map(({ check, status }) => {
          const { icon: Icon, label, color } = outcomes[status];
          return (
            <li key={check} className="flex gap-2.5">
              <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${color}`} />
              <span>
                {checks[check]}. <span className={`font-medium ${color}`}>{label}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-muted">
        We never run submitted code, so run your own tests before you use this.
      </p>
    </section>
  );
}

function Changes({ result }: { result: RefactoringResult }) {
  return (
    <section aria-labelledby="changes">
      <h3 id="changes" className="font-semibold">
        What changed
      </h3>
      <ol className="mt-3 grid gap-4 text-sm">
        {result.transformations.map(({ rule, safety, line }, index) => (
          <li key={index} className="grid grid-cols-[4.5rem_1fr] gap-3">
            <span className="pt-0.5 font-mono text-xs text-muted">Line {line}</span>
            <div>
              <p className="font-medium">{transformationRules[rule]?.title ?? rule}</p>
              <p className="text-muted">
                {safety === 'needs_review' && (
                  <strong className="font-semibold text-danger">Needs your review. </strong>
                )}
                {transformationRules[rule]?.reason}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TakeOutput({ output }: { output: string }) {
  const [message, setMessage] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setMessage('Copied to the clipboard.');
    } catch {
      setMessage('Your browser blocked copying. Download the file instead.');
    }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([output], { type: 'text/x-python' }));
    Object.assign(document.createElement('a'), { href: url, download: 'refactored.py' }).click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={() => void copy()}>
        <Copy aria-hidden className="size-4" />
        Copy code
      </Button>
      <Button onClick={download}>
        <Download aria-hidden className="size-4" />
        Download
      </Button>
      <p role="status" className="text-sm text-muted">
        {message}
      </p>
    </div>
  );
}

interface DecisionProps {
  refactoring: Refactoring;
  output: string;
  canDecide: boolean;
}

function Decision({ refactoring, output, canDecide }: DecisionProps) {
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: (decision: 'accepted' | 'rejected') => api.decide(refactoring.id, decision),
    onSuccess: (updated) => queryClient.setQueryData(['refactoring', refactoring.id], updated),
  });
  return (
    <div className="grid gap-4 border-t border-line p-4">
      {refactoring.decision === 'pending' && canDecide && (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="primary"
            disabled={decide.isPending}
            onClick={() => decide.mutate('accepted')}
          >
            Accept changes
          </Button>
          <Button disabled={decide.isPending} onClick={() => decide.mutate('rejected')}>
            Reject
          </Button>
        </div>
      )}
      <div role="status" className="text-sm empty:hidden">
        {refactoring.decision === 'accepted' && 'Accepted. Take the code from here.'}
        {refactoring.decision === 'rejected' && 'Rejected. Your code is as you submitted it.'}
      </div>
      {refactoring.decision === 'accepted' && <TakeOutput output={output} />}
      {decide.isError && (
        <Notice tone="error" title="Your decision was not saved">
          {decide.error.message}
        </Notice>
      )}
    </div>
  );
}

export function Proposal({
  refactoring,
  result,
  source,
  canDecide,
}: {
  refactoring: Refactoring;
  result: RefactoringResult;
  source: string;
  canDecide: boolean;
}) {
  switch (result.outcome) {
    case 'no_changes':
      return (
        <Notice title="Nothing to change">
          None of the rules in this mode apply to your code.
        </Notice>
      );
    case 'unparseable':
      return (
        <Notice title="This code could not be parsed">
          Refactoring needs code that is valid Python 3.13. Fix the syntax error and submit it
          again.
        </Notice>
      );
    case 'rejected_by_verification':
      return (
        <Notice tone="error" title="We withheld a proposal">
          A change was prepared, but it did not pass our checks, so it is not shown. Your code was
          not altered.
        </Notice>
      );
    case 'proposed':
      if (refactoring.output === null) {
        return <Notice title="The proposed code has been erased" />;
      }
      return (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 overflow-hidden rounded-md border border-line bg-surface lg:sticky lg:top-4">
            <div className="h-[55vh] min-h-80">
              <DiffViewer original={source} modified={refactoring.output} />
            </div>
            <Decision refactoring={refactoring} output={refactoring.output} canDecide={canDecide} />
          </div>
          <div className="grid gap-8">
            <Changes result={result} />
            <Checks result={result} />
          </div>
        </div>
      );
  }
}
