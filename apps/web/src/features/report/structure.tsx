import type { AnalysisReport } from '@tracefold/contracts';

const VISIBLE_FUNCTIONS = 12;

const conventions = {
  lower_case: 'single word',
  snake_case: 'snake_case',
  camel_case: 'camelCase',
  pascal_case: 'PascalCase',
  upper_case: 'UPPER_CASE',
  other: 'other',
} as const;

function Facts({ facts }: { facts: [string, string | number][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
      {facts.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted">{name}</dt>
          <dd className="text-right font-mono">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Structure({ report }: { report: AnalysisReport }) {
  const { structure, lines, coverage } = report;
  const functions = (structure?.functions ?? []).toSorted((a, b) => b.cyclomatic - a.cyclomatic);
  const naming = structure
    ? Object.entries(conventions)
        .map(
          ([key, label]) =>
            [label, structure.identifiers[key as keyof typeof conventions]] as const,
        )
        .filter(([, count]) => count > 0)
        .map(([label, count]) => `${count} ${label}`)
        .join(', ')
    : null;
  return (
    <section aria-labelledby="structure">
      <h2 id="structure" className="text-lg">
        Structure
      </h2>
      <p className="mt-1 max-w-[70ch] text-sm text-muted">
        These describe the code. None of them is evidence about who or what wrote it.
      </p>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="panel p-6">
          <Facts
            facts={[
              ['Lines', lines.total],
              ['Code', lines.code],
              ['Comments', lines.comment],
              ['Blank', lines.blank],
              ['Lines evaluated', `${coverage.evaluated_lines} of ${coverage.total_lines}`],
              ...(structure
                ? ([
                    ['Repeated lines', structure.duplication.duplicated_lines],
                    ['Tokens', structure.tokens.total],
                    ['Distinct tokens', structure.tokens.distinct],
                    ['Token entropy', `${structure.tokens.entropy_bits} bits`],
                    ['Distinct names', structure.identifiers.distinct],
                  ] satisfies [string, string | number][])
                : []),
            ]}
          />
          {naming && <p className="mt-3 text-sm text-muted">Naming: {naming}.</p>}
        </div>
        {functions.length > 0 && (
          <div
            className="panel overflow-x-auto p-6"
            tabIndex={0}
            role="region"
            aria-labelledby="functions"
          >
            <table className="w-full text-sm">
              <caption id="functions" className="pb-2 text-left font-semibold">
                {functions.length > VISIBLE_FUNCTIONS
                  ? `The ${VISIBLE_FUNCTIONS} most complex of ${functions.length} functions`
                  : 'Functions, most complex first'}
              </caption>
              <thead>
                <tr className="border-b border-line-strong text-muted">
                  <th scope="col" className="py-2 pr-4 text-left font-medium">
                    Lines
                  </th>
                  {['Paths', 'Nesting', 'Parameters', 'Code lines'].map((name) => (
                    <th key={name} scope="col" className="py-2 pl-4 text-right font-medium">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-mono">
                {functions.slice(0, VISIBLE_FUNCTIONS).map((metrics, index) => (
                  <tr key={index} className="hover:bg-sunken">
                    <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                      {metrics.start_line}-{metrics.end_line}
                    </th>
                    {[
                      metrics.cyclomatic,
                      metrics.max_nesting,
                      metrics.parameters,
                      metrics.code_lines,
                    ].map((value, column) => (
                      <td key={column} className="py-1.5 pl-4 text-right">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
