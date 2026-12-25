'use client';

import { Highlighter } from 'lucide-react';
import { Button } from '@/components/button';

export type AuthorshipKind = 'unknown' | 'no_ai' | 'ranges';

const options: { value: AuthorshipKind; label: string }[] = [
  { value: 'unknown', label: 'I would rather not say' },
  { value: 'no_ai', label: 'No AI was used' },
  { value: 'ranges', label: 'AI helped with some lines' },
];

interface AuthorshipFieldProps {
  kind: AuthorshipKind;
  onKindChange: (kind: AuthorshipKind) => void;
  lines: string;
  onLinesChange: (lines: string) => void;
  error: string | null;
  /** Absent when the plain text editor is in use. */
  onMarkSelection?: (() => void) | undefined;
}

export function AuthorshipField(props: AuthorshipFieldProps) {
  const { kind, onKindChange, lines, onLinesChange, error, onMarkSelection } = props;
  return (
    <fieldset>
      <legend className="font-semibold">How was this written?</legend>
      <p id="authorship-help" className="mt-1 text-sm text-muted">
        Reported as your statement, separately from anything we measure.
      </p>
      <div className="mt-4 grid gap-2">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="choice flex min-h-12 items-center gap-3 px-3 text-sm font-medium"
          >
            <input
              type="radio"
              name="authorship"
              value={value}
              checked={kind === value}
              onChange={() => onKindChange(value)}
              aria-describedby="authorship-help"
              className="size-4 accent-accent"
            />
            {label}
          </label>
        ))}
      </div>
      {kind === 'ranges' && (
        <div className="mt-2 border-l-4 border-declared pl-4">
          <label htmlFor="ai-lines" className="text-sm font-medium">
            Lines AI helped with
          </label>
          <input
            id="ai-lines"
            value={lines}
            onChange={(event) => onLinesChange(event.target.value)}
            aria-describedby="ai-lines-help"
            aria-invalid={error !== null}
            autoComplete="off"
            className="mt-1 min-h-11 w-full rounded-md border border-line-strong bg-surface px-3 font-mono text-sm aria-invalid:border-danger"
          />
          <p
            id="ai-lines-help"
            className={`mt-1 text-xs ${error ? 'font-medium text-danger' : 'text-muted'}`}
          >
            {error ?? 'For example: 3, 10-24'}
          </p>
          {onMarkSelection && (
            <Button className="mt-3" onClick={onMarkSelection}>
              <Highlighter aria-hidden className="size-4" />
              Add selected lines
            </Button>
          )}
        </div>
      )}
    </fieldset>
  );
}
