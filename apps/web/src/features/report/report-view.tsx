'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  type Analysis,
  isFinished,
  languages,
  type LineRange,
  type Permission,
} from '@tracefold/contracts';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef } from 'react';
import { Button, buttonClass } from '@/components/button';
import type { CodeEditorHandle } from '@/components/code-editor';
import { CodeEditor } from '@/components/editors';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { useMe } from '@/features/account/queries';
import { api, RequestError } from '@/lib/api-client';
import { Authorship } from './authorship';
import { EraseSource } from './erase-source';
import { Findings } from './findings';
import { jobErrors } from './job-errors';
import { useAnalysis, useSource } from './queries';
import { type AiProvider, RefactorSection } from './refactor-section';
import { Structure } from './structure';

const languageOf = (analysis: Analysis) => languages.find(({ id }) => id === analysis.language);

const Frame = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">{children}</div>
);

const NewAnalysis = () => (
  <Link href="/analyze" className={buttonClass('secondary')}>
    New analysis
  </Link>
);

function Failure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Frame>
      <h1 className="text-xl">{title}</h1>
      <p className="mt-3 mb-6 max-w-[60ch] text-muted">{children}</p>
      <NewAnalysis />
    </Frame>
  );
}

function Waiting({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => api.cancelAnalysis(id),
    // It may have finished first; either way the server knows the outcome.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['analysis', id] }),
  });
  return (
    <Frame>
      <h1 className="text-xl">Analyzing your code</h1>
      <p role="status" className="mt-3 mb-6 text-muted">
        This usually takes about a second.
      </p>
      <div aria-hidden className="panel relative mb-6 h-60 max-w-xl p-6">
        <div className="grid gap-4">
          {['w-2/5', 'w-3/5', 'w-1/2', 'w-4/5', 'w-2/3', 'w-1/3', 'w-1/2'].map((width, index) => (
            <div key={index} className={`h-3 rounded-[4px] bg-line ${width}`} />
          ))}
        </div>
        <div className="scan absolute inset-x-0 top-0 h-8 border-b-2 border-accent bg-accent-wash opacity-70" />
      </div>
      <Button disabled={cancel.isPending} onClick={() => cancel.mutate()}>
        Cancel
      </Button>
    </Frame>
  );
}

function SourceState({ analysis }: { analysis: Analysis }) {
  const expiry = new Date(analysis.source.expires_at);
  const time = expiry.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const messages = {
    available: `Source is kept until ${time}, then erased.`,
    deleted: 'You erased the source. This report is all that remains.',
    expired: 'The source has expired and was erased. This report is all that remains.',
  };
  return <p className="mt-1 text-sm text-muted">{messages[analysis.source.status]}</p>;
}

function KeepReport() {
  const { data: me } = useMe();
  if (!me || me.user) return null;
  return (
    <p className="mt-1 text-sm text-muted">
      This report is removed 24 hours after your first visit.{' '}
      <Link href="/sign-up" className="link">
        Create an account to keep it
      </Link>
    </p>
  );
}

function CodeAndFindings({ analysis, source }: { analysis: Analysis; source: string | undefined }) {
  const editor = useRef<CodeEditorHandle>(null);
  const container = useRef<HTMLDivElement>(null);
  if (!analysis.report) return null;

  function reveal(range: LineRange) {
    container.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    editor.current?.revealLines(range);
  }
  const hasSource = source !== undefined;
  return (
    <div
      ref={container}
      className={`grid panel ${hasSource ? 'lg:h-[36rem] lg:grid-cols-[minmax(0,1fr)_24rem]' : ''}`}
    >
      {hasSource && (
        <div className="h-96 border-b border-line lg:h-auto lg:border-r lg:border-b-0">
          <CodeEditor
            ref={editor}
            label="Submitted code"
            value={source}
            language={analysis.language}
            declared={
              analysis.declaration.kind === 'ranges' ? analysis.declaration.ranges : undefined
            }
          />
        </div>
      )}
      <Findings report={analysis.report} onSelect={hasSource ? reveal : undefined} />
    </div>
  );
}

function FinishedReport({
  analysis,
  aiProvider,
}: {
  analysis: Analysis;
  aiProvider: AiProvider | undefined;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isAvailable = analysis.source.status === 'available';
  const may = (action: Permission) => analysis.allowed_actions.includes(action);
  const canRead = isAvailable && may('source:read');
  const source = useSource(analysis.id, canRead);
  const { report } = analysis;
  const language = languageOf(analysis);

  useEffect(() => {
    // The waiting screen just disappeared, so give focus somewhere to go.
    if (document.activeElement === document.body) heading.current?.focus();
  }, []);

  if (!report) return null;
  return (
    <Frame>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-xl outline-none">
            {language?.label} report
          </h1>
          <SourceState analysis={analysis} />
          <KeepReport />
        </div>
        <div className="flex flex-wrap gap-3">
          <NewAnalysis />
          {isAvailable && may('source:erase') && (
            <EraseSource analysisId={analysis.id} onErased={() => heading.current?.focus()} />
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-12">
        {report.syntax.status === 'invalid' && (
          <Notice title={`Syntax error near line ${report.syntax.error_lines[0]}`}>
            {report.structure
              ? 'The rest of the file was still analyzed. Affected lines are not counted as evaluated.'
              : 'The file could not be parsed, so only line counts are available. Check that you chose the right language.'}
          </Notice>
        )}
        <Authorship report={report} />
        {source.isError ? (
          <Notice tone="error" title="The source could not be loaded">
            {source.error.message}
          </Notice>
        ) : null}
        {report.structure && (
          <CodeAndFindings analysis={analysis} source={canRead ? source.data : undefined} />
        )}
        <Structure report={report} />
        {language?.refactoring && canRead && source.data !== undefined && (
          <RefactorSection analysis={analysis} source={source.data} aiProvider={aiProvider} />
        )}
        {language && !language.refactoring && (
          <p className="text-sm text-muted">
            Refactoring is available for Python only.{' '}
            <Link href="/languages" className="link">
              See what each language supports
            </Link>
          </p>
        )}
      </div>
    </Frame>
  );
}

export function ReportView({ id, aiProvider }: { id: string; aiProvider: AiProvider | undefined }) {
  const { data: analysis, error } = useAnalysis(id);
  if (!analysis) {
    if (error instanceof RequestError && error.code === 'not_found') {
      return (
        <Failure title="This report is not available">
          It may have expired, or belong to a workspace you are not in. Reports made without an
          account are removed after 24 hours.
        </Failure>
      );
    }
    if (error) return <Failure title="The report could not be loaded">{error.message}</Failure>;
    return (
      <Frame>
        <h1 className="text-xl">Report</h1>
        <Skeleton label="Loading">
          <div className="skeleton mt-3 h-5 w-64" />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {['a', 'b', 'c', 'd'].map((key) => (
              <div key={key} className="skeleton h-32" />
            ))}
          </div>
          <div className="skeleton mt-12 h-[36rem]" />
        </Skeleton>
      </Frame>
    );
  }
  if (!isFinished(analysis.status)) return <Waiting id={id} />;
  if (analysis.status === 'SUCCEEDED')
    return <FinishedReport analysis={analysis} aiProvider={aiProvider} />;
  if (analysis.status === 'CANCELLED') {
    return <Failure title="Analysis cancelled">No report was made for this code.</Failure>;
  }
  return (
    <Failure title="The analysis did not finish">
      {analysis.error ? jobErrors[analysis.error] : 'It waited too long to start. Submit it again.'}
    </Failure>
  );
}
