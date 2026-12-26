'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  countLines,
  type CreateAnalysis,
  type Declaration,
  languageForFilename,
  type LanguageId,
  languages,
  MAX_DECLARED_RANGES,
  MAX_SOURCE_BYTES,
} from '@tracefold/contracts';
import { FileCodeIcon, UploadSimpleIcon } from '@/components/icons';
import { useRouter } from 'next/navigation';
import { type ChangeEvent, type SubmitEvent, useRef, useState } from 'react';
import { Button } from '@/components/button';
import type { CodeEditorHandle } from '@/components/code-editor';
import { CodeEditor } from '@/components/editors';
import { Notice } from '@/components/notice';
import { Select } from '@/components/select';
import { can, useActiveWorkspace } from '@/features/account/queries';
import { AnalysesLeft, SeePlans } from '@/features/plans/usage';
import { api } from '@/lib/api-client';
import { useIsCompact } from '@/lib/browser-state';
import { formatRanges, mergeRanges, parseRanges } from '@/lib/line-ranges';
import { AuthorshipField, type AuthorshipKind } from './authorship-field';
import { EXAMPLE } from './example';

const byteLength = (text: string) => new TextEncoder().encode(text).length;
const kilobytes = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;
const languageOptions = languages.map(({ id, label, extensions }) => ({
  value: id,
  label,
  hint: extensions.join(' '),
}));
const extensions = languages.flatMap((language) => language.extensions);

function declarationProblem(kind: AuthorshipKind, lines: string, source: string): string | null {
  if (kind !== 'ranges') return null;
  const ranges = parseRanges(lines);
  if (!ranges) return 'Use line numbers and ranges, such as 3, 10-24.';
  if (ranges.length === 0) return 'Enter at least one line.';
  if (ranges.length > MAX_DECLARED_RANGES) return `Use at most ${MAX_DECLARED_RANGES} ranges.`;
  const available = countLines(source);
  if ((ranges.at(-1)?.end_line ?? 0) > available) return `The code has only ${available} lines.`;
  return null;
}

function toDeclaration(kind: AuthorshipKind, lines: string): Declaration {
  return kind === 'ranges' ? { kind, ranges: parseRanges(lines) ?? [] } : { kind };
}

export function AnalyzeForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isCompact = useIsCompact();
  const editor = useRef<CodeEditorHandle>(null);
  const [language, setLanguage] = useState<LanguageId>('python');
  const [source, setSource] = useState('');
  const [isDragging, setDragging] = useState(false);
  const [kind, setKind] = useState<AuthorshipKind>('unknown');
  const [lines, setLines] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [showsLineError, setShowsLineError] = useState(false);
  // Reused for retries of the same content, so a lost reply submits once.
  const attempt = useRef({ content: '', key: '' });

  const submission = useMutation({
    mutationFn: (body: CreateAnalysis) => {
      const content = JSON.stringify(body);
      if (attempt.current.content !== content) {
        attempt.current = { content, key: crypto.randomUUID() };
      }
      return api.createAnalysis(body, attempt.current.key);
    },
    onSuccess: (analysis, body) => {
      queryClient.setQueryData(['analysis', analysis.id], analysis);
      queryClient.setQueryData(['source', analysis.id], body.source);
      router.push(`/analyses/${analysis.id}`);
    },
  });

  const size = byteLength(source);
  const lineError = declarationProblem(kind, lines, source);
  const isBusy = submission.isPending || submission.isSuccess;
  const workspace = useActiveWorkspace();
  const mayNotSubmit = workspace !== undefined && !can(workspace, 'analysis:create');

  function submit() {
    setShowsLineError(true);
    if (source.trim() === '') return setProblem('Paste some code or open a file first.');
    if (size > MAX_SOURCE_BYTES) {
      const limit = kilobytes(MAX_SOURCE_BYTES);
      return setProblem(
        `This is ${kilobytes(size)}. The limit is ${limit}, so submit a part of it.`,
      );
    }
    setProblem(null);
    if (lineError || isBusy || mayNotSubmit) return;
    submission.mutate({ language, source, declaration: toDeclaration(kind, lines) });
  }

  async function openFile(file: File | undefined) {
    if (!file) return;
    const detected = languageForFilename(file.name);
    if (!detected) {
      setProblem(`${file.name} is not a supported file type. Use ${extensions.join(', ')}.`);
    } else if (file.size > MAX_SOURCE_BYTES) {
      setProblem(
        `${file.name} is ${kilobytes(file.size)}. The limit is ${kilobytes(MAX_SOURCE_BYTES)}.`,
      );
    } else {
      setSource(await file.text());
      setLanguage(detected.id);
      setProblem(null);
    }
  }

  function markSelection() {
    const selected = editor.current?.selectedLines();
    if (selected) setLines(formatRanges(mergeRanges([...(parseRanges(lines) ?? []), selected])));
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        submit();
      }}
      className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="min-w-0 panel">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
          <Select
            label="Language"
            hideLabel
            value={language}
            onChange={setLanguage}
            options={languageOptions}
            className="w-48"
          />
          <label className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line-strong px-4 text-sm font-semibold hover:border-ink hover:bg-sunken has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <UploadSimpleIcon weight="bold" aria-hidden className="size-4" />
            Open file
            <input
              type="file"
              accept={extensions.join(',')}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                void openFile(event.target.files?.[0]);
                // So that choosing the same file again is noticed.
                event.target.value = '';
              }}
              className="sr-only"
            />
          </label>
          {source === '' && (
            <Button
              onClick={() => {
                setSource(EXAMPLE);
                setLanguage('python');
                setProblem(null);
              }}
            >
              Load an example
            </Button>
          )}
          <p className="ml-auto font-mono text-xs text-muted">{kilobytes(size)}</p>
        </div>
        <div
          className="relative h-[60vh] min-h-80"
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setDragging(false);
            }
          }}
          onDropCapture={(event) => {
            if (!event.dataTransfer.types.includes('Files')) return;
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            void openFile(event.dataTransfer.files[0]);
          }}
        >
          {(source === '' || isDragging) && (
            <div
              className={`pointer-events-none absolute inset-4 z-1 grid place-content-center justify-items-center border-2 border-dashed p-6 text-center ${
                isDragging ? 'border-accent bg-accent-wash' : 'border-line'
              }`}
            >
              <FileCodeIcon weight="duotone" aria-hidden className="size-12 text-accent" />
              <p className="mt-4 font-semibold">
                {isDragging ? 'Drop it to open it' : 'Paste code, or drop a file here'}
              </p>
              <p className="mt-1 max-w-[36ch] text-sm text-muted">
                One file, up to {kilobytes(MAX_SOURCE_BYTES)}.
              </p>
            </div>
          )}
          {isCompact ? (
            <textarea
              aria-label="Source code"
              value={source}
              onChange={(event) => setSource(event.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              wrap="off"
              className="block size-full resize-none bg-surface p-4 font-mono text-base outline-offset-[-2px]"
            />
          ) : (
            <CodeEditor
              ref={editor}
              label="Source code. Press Control M to let Tab leave the editor."
              value={source}
              language={language}
              onChange={setSource}
              onSubmit={submit}
              declared={kind === 'ranges' ? (parseRanges(lines) ?? []) : []}
            />
          )}
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <AuthorshipField
          kind={kind}
          onKindChange={setKind}
          lines={lines}
          onLinesChange={setLines}
          error={showsLineError ? lineError : null}
          onMarkSelection={isCompact ? undefined : markSelection}
        />
        {mayNotSubmit && (
          <Notice title="You cannot submit code here">
            Your role in this workspace is read-only for code. Choose another workspace above.
          </Notice>
        )}
        {problem && <Notice tone="error" title={problem} />}
        {submission.isError && (
          <Notice tone="error" title="Your code was not submitted">
            {submission.error.message}
            <SeePlans after={submission.error} />
          </Notice>
        )}
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={isBusy || mayNotSubmit}
            className="w-full"
          >
            {isBusy ? 'Submitting' : 'Analyze code'}
          </Button>
          {!isCompact && (
            <p className="mt-2 text-center text-xs text-muted">
              or press Ctrl + Enter in the editor
            </p>
          )}
          <AnalysesLeft />
        </div>
      </div>
    </form>
  );
}
