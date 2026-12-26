'use client';

import {
  type AnalysisReport,
  type Finding,
  findingRules,
  type LineRange,
} from '@tracefold/contracts';
import { InfoIcon, WarningIcon } from '@/components/icons';

const lineLabel = ({ start_line, end_line }: LineRange) =>
  start_line === end_line ? `Line ${start_line}` : `Lines ${start_line}-${end_line}`;

function detail({ values }: Finding): string | null {
  const { limit, first_line, ...measured } = values;
  if (first_line !== undefined) return `First seen at line ${first_line}.`;
  const [entry] = Object.entries(measured);
  if (!entry || limit === undefined) return null;
  return `Measured ${entry[1]}, and the guideline is at most ${limit}.`;
}

function FindingItem({ finding, onSelect }: { finding: Finding; onSelect?: () => void }) {
  const rule = findingRules[finding.rule];
  const isWarning = finding.severity === 'warning';
  const Icon = isWarning ? WarningIcon : InfoIcon;
  return (
    <li className="flex gap-3 border-t border-line p-4 transition-colors first:border-t-0 hover:bg-sunken">
      <Icon
        weight="duotone"
        role="img"
        aria-label={isWarning ? 'Warning' : 'Suggestion'}
        className={`mt-0.5 size-5 shrink-0 ${isWarning ? 'text-danger' : 'text-muted'}`}
      />
      <div className="min-w-0 text-sm">
        <h3 className="font-semibold tracking-normal">{rule?.title ?? finding.rule}</h3>
        <p className="mt-1 text-muted">
          {rule?.advice} {detail(finding)}
        </p>
        {onSelect ? (
          <button type="button" onClick={onSelect} className="link -my-1 min-h-9 font-mono text-xs">
            {lineLabel(finding)}
          </button>
        ) : (
          <p className="mt-1 font-mono text-xs">{lineLabel(finding)}</p>
        )}
      </div>
    </li>
  );
}

interface FindingsProps {
  report: AnalysisReport;
  /** Absent once the source is gone and there is nothing to point at. */
  onSelect?: ((range: LineRange) => void) | undefined;
}

export function Findings({ report, onSelect }: FindingsProps) {
  const { findings, findings_total: total } = report;
  const heading = total === 0 ? 'No findings' : `${total} finding${total === 1 ? '' : 's'}`;
  return (
    <section aria-labelledby="findings" className="flex min-h-0 flex-col">
      <h2
        id="findings"
        className={`border-b border-line p-4 text-base ${total > 0 ? 'on-carnation' : ''}`}
      >
        {heading}
      </h2>
      {total === 0 ? (
        <p className="p-4 text-sm text-muted">
          None of the {Object.keys(findingRules).length} rules matched. That covers structure, not
          whether the code is correct.
        </p>
      ) : (
        <ul className="min-h-0 overflow-y-auto" tabIndex={0} aria-labelledby="findings">
          {findings.map((finding, index) => (
            <FindingItem
              key={index}
              finding={finding}
              {...(onSelect && { onSelect: () => onSelect(finding) })}
            />
          ))}
        </ul>
      )}
      {total > findings.length && (
        <p className="border-t border-line p-4 text-sm text-muted">
          Showing the first {findings.length}.
        </p>
      )}
    </section>
  );
}
