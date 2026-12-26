import type { AnalysisReport } from '@tracefold/contracts';
import Link from 'next/link';
import type { ReactNode } from 'react';

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

interface MeasureProps {
  name: string;
  value: string;
  className?: string;
  children: ReactNode;
}

function Measure({ name, value, className = '', children }: MeasureProps) {
  return (
    <div
      className={`${className} border-line p-5 not-first:border-t sm:p-6 lg:not-first:border-t-0 lg:not-first:border-l`}
    >
      <dt className="text-sm font-medium text-muted">{name}</dt>
      <dd>
        <p className="mt-1.5 figure text-lg">{value}</p>
        <p className="mt-1 text-sm text-muted">{children}</p>
      </dd>
    </div>
  );
}

function likelihood(detection: AnalysisReport['detection']): { value: string; note: string } {
  switch (detection.status) {
    case 'model_unavailable':
      return {
        value: 'Not available',
        note: 'No detection model has passed our release tests, so there is no score to show.',
      };
    case 'insufficient_evidence':
      return {
        value: 'Not enough evidence',
        note: `Model ${detection.model_version} could not reach a reliable estimate for this code.`,
      };
    case 'scored':
      return {
        value: `${Math.round(detection.likelihood * 100)}%`,
        note: `Estimated by model ${detection.model_version}. This is a likelihood, not proof.`,
      };
  }
}

/** Four separate answers. They measure different things and are never combined. */
export function Authorship({ report }: { report: AnalysisReport }) {
  const { contribution } = report;
  const { declared_ai_lines: ai, declared_human_lines: human, basis_lines: basis } = contribution;
  const model = likelihood(report.detection);
  const share = (lines: number) => `${(lines / Math.max(basis, 1)) * 100}%`;
  return (
    <section aria-labelledby="authorship">
      <h2 id="authorship" className="text-lg">
        Authorship evidence
      </h2>
      <div className="panel mt-4">
        <div aria-hidden className="flex h-9 border-b border-line">
          <span className="bg-declared" style={{ width: share(ai) }} />
          <span className="bg-accent" style={{ width: share(human) }} />
          <span className="hatched flex-1" />
        </div>
        <dl className="grid lg:grid-cols-4">
          <Measure
            name="Declared"
            value={`${ai} of ${plural(basis, 'line')}`}
            className={ai > 0 ? 'on-canary' : ''}
          >
            {human > 0
              ? 'You stated that no AI was used.'
              : 'Lines you marked as written with help from AI.'}
          </Measure>
          <Measure name="Unknown" value={plural(contribution.unknown_lines, 'line')}>
            Nobody has said how these were written. That does not make them human.
          </Measure>
          <Measure name="Recorded" value="Not connected">
            No editor or repository has supplied a record for this code.
          </Measure>
          <Measure name="Model likelihood" value={model.value}>
            {model.note}{' '}
            <Link href="/methodology" className="link">
              How we decide
            </Link>
          </Measure>
        </dl>
      </div>
    </section>
  );
}
