'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { type AnalysisSummary, isFinished, languages } from '@tracefold/contracts';
import { ArrowRightIcon } from '@/components/icons';
import Link from 'next/link';
import { Button, buttonClass } from '@/components/button';
import { Mark } from '@/components/mark';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { useActiveWorkspace } from '@/features/account/queries';
import { api } from '@/lib/api-client';

const labelOf = (id: string) => languages.find((language) => language.id === id)?.label ?? id;
const extensionOf = (id: string) =>
  languages.find((language) => language.id === id)?.extensions[0]?.slice(1);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

const sources = { available: 'Source kept', deleted: 'Source erased', expired: 'Source expired' };

function outcome({ status, total_lines, findings }: AnalysisSummary): string {
  if (!isFinished(status)) return 'In progress';
  if (status === 'CANCELLED') return 'Cancelled';
  if (status !== 'SUCCEEDED') return 'Did not finish';
  return `${plural(total_lines ?? 0, 'line')}${findings ? '' : ', no findings'}`;
}

export function History() {
  const workspace = useActiveWorkspace();
  const analyses = useInfiniteQuery({
    queryKey: ['analyses'],
    queryFn: ({ pageParam }) => api.analyses(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next_cursor,
    staleTime: 0,
  });
  const all = analyses.data?.pages.flatMap(({ data }) => data);
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl">Reports</h1>
          {workspace && <p className="mt-1 text-sm text-muted">In {workspace.name}</p>}
        </div>
        {all && all.length > 0 && (
          <Link href="/analyze" className={buttonClass()}>
            New analysis
          </Link>
        )}
      </div>
      <div className="mt-8">
        {analyses.isError && (
          <Notice tone="error" title="Reports could not be loaded">
            {analyses.error.message}
          </Notice>
        )}
        {analyses.isPending && (
          <Skeleton label="Loading">
            <div className="grid gap-3">
              {['a', 'b', 'c', 'd'].map((key) => (
                <div key={key} className="skeleton h-18" />
              ))}
            </div>
          </Skeleton>
        )}
        {all?.length === 0 && (
          <div className="panel p-8 sm:p-12">
            <Mark className="size-14 bg-cobalt p-1.5" />
            <h2 className="mt-6 text-lg">No reports yet</h2>
            <p className="mt-2 max-w-[60ch] text-muted">
              Submit a file to see its structure, what is worth fixing, and which lines were
              declared as AI-assisted.
            </p>
            <Link href="/analyze" className={`${buttonClass()} mt-6`}>
              Analyze code
            </Link>
          </div>
        )}
        {all && all.length > 0 && (
          <ul className="grid gap-3">
            {all.map((analysis) => (
              <li key={analysis.id}>
                <Link
                  href={`/analyses/${analysis.id}`}
                  className="group panel grid items-center gap-x-6 gap-y-1 p-4 text-sm transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-float sm:grid-cols-[3rem_9rem_1fr_8rem_auto_1.25rem]"
                >
                  <span
                    aria-hidden
                    className="on-cobalt grid size-12 place-items-center font-mono text-sm font-semibold max-sm:hidden"
                  >
                    {extensionOf(analysis.language)}
                  </span>
                  <span className="text-base font-semibold">{labelOf(analysis.language)}</span>
                  <span>
                    {outcome(analysis)}
                    {!!analysis.findings && (
                      <span className="on-carnation ml-2.5 inline-block px-2 py-0.5 font-medium">
                        {plural(analysis.findings, 'finding')}
                      </span>
                    )}
                  </span>
                  <span className="text-muted">{sources[analysis.source_status]}</span>
                  <time dateTime={analysis.created_at} className="text-muted">
                    {new Date(analysis.created_at).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </time>
                  <ArrowRightIcon
                    weight="bold"
                    aria-hidden
                    className="size-5 text-muted transition-transform group-hover:translate-x-1 max-sm:hidden"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {analyses.hasNextPage && (
          <Button
            className="mt-6"
            disabled={analyses.isFetchingNextPage}
            onClick={() => void analyses.fetchNextPage()}
          >
            Show older reports
          </Button>
        )}
      </div>
    </div>
  );
}
