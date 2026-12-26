import { languages, plannedLanguages } from '@tracefold/contracts';
import { CheckIcon, MinusIcon } from '@/components/icons';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Supported languages',
  description: 'What Tracefold can analyze, refactor and detect in each programming language.',
  alternates: { canonical: '/languages' },
};

const capabilities = [
  { key: 'analysis', label: 'Structure report' },
  { key: 'refactoring', label: 'Refactoring' },
  { key: 'detection', label: 'AI likelihood' },
] as const;

export default function LanguagesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl">Supported languages</h1>
      <p className="mt-3 max-w-[65ch] text-muted">
        Accepting a file is not the same as understanding it, so each capability is listed on its
        own.
      </p>
      <div
        className="panel mt-10 overflow-x-auto px-6 py-3"
        tabIndex={0}
        role="region"
        aria-label="Capabilities"
      >
        <table className="w-full min-w-xl text-sm">
          <thead>
            <tr className="border-b border-line-strong text-muted">
              <th scope="col" className="py-3 pr-4 text-left font-medium">
                Language
              </th>
              {capabilities.map(({ key, label }) => (
                <th key={key} scope="col" className="px-4 py-3 text-left font-medium">
                  {label}
                </th>
              ))}
              <th scope="col" className="py-3 pl-4 text-left font-medium">
                Parser
              </th>
            </tr>
          </thead>
          <tbody>
            {languages.map((language) => (
              <tr key={language.id} className="border-line not-first:border-t">
                <th scope="row" className="py-3 pr-4 text-left font-semibold">
                  {language.label}
                  <span className="block font-mono text-xs font-normal text-muted">
                    {language.extensions.join(' ')}
                  </span>
                </th>
                {capabilities.map(({ key }) => (
                  <td key={key} className="px-4 py-3">
                    <span className="flex items-center gap-2">
                      {language[key] ? (
                        <CheckIcon weight="bold" aria-hidden className="size-4 text-success" />
                      ) : (
                        <MinusIcon weight="bold" aria-hidden className="size-4 text-muted" />
                      )}
                      {language[key] ? 'Yes' : 'Not yet'}
                    </span>
                  </td>
                ))}
                <td className="py-3 pl-4 text-muted">{language.parser}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-12 text-lg">Planned</h2>
      <p className="mt-2 max-w-[75ch] text-muted">
        {plannedLanguages.join(', ')}. Submitting one of these returns an error, not a guess.
      </p>
    </div>
  );
}
