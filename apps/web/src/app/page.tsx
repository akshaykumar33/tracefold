import { languages } from '@tracefold/contracts';
import { ArrowRightIcon, CheckIcon, MinusIcon } from '@/components/icons';
import Link from 'next/link';
import { buttonClass } from '@/components/button';
import { CodeLine } from '@/features/home/code-line';
import { DeclareDemo } from '@/features/home/declare-demo';
import { HeroPaper } from '@/features/home/hero-paper';
import { ProofDemo } from '@/features/home/proof-demo';
import { ScreenGallery } from '@/features/home/screen-gallery';
import { sampleLines } from '@/features/home/sample';

const AnalyzeLink = () => (
  <Link href="/analyze" className={buttonClass()}>
    Analyze code
    <ArrowRightIcon weight="bold" aria-hidden className="size-4" />
  </Link>
);

function Works({ isWorking }: { isWorking: boolean }) {
  const Icon = isWorking ? CheckIcon : MinusIcon;
  return (
    <span className="flex items-center gap-1.5">
      <Icon
        weight="bold"
        aria-hidden
        className={`size-4 ${isWorking ? 'text-success' : 'text-muted'}`}
      />
      {isWorking ? 'Yes' : 'Not yet'}
    </span>
  );
}

export default function HomePage() {
  return (
    <div className="overflow-x-clip">
      <section className="chrome">
        <div className="mx-auto grid max-w-7xl items-center gap-x-4 gap-y-6 px-4 pt-10 pb-12 sm:px-6 lg:min-h-[min(46rem,calc(100dvh-4rem))] lg:grid-cols-[7fr_6fr] lg:pt-2">
          <div className="relative z-1">
            <h1 className="text-3xl">Evidence about code, without guesses</h1>
            <p className="mt-7 max-w-[38ch] text-lg text-muted">
              Tracefold measures structure, records declared AI use and checks every refactoring. It
              never invents a score.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <AnalyzeLink />
              <Link href="/methodology" className={buttonClass('secondary')}>
                Read the method
              </Link>
            </div>
          </div>
          <HeroPaper />
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:py-32">
          <h2 className="max-w-[18ch] text-2xl">One percentage would hide the answer</h2>
          <p className="mt-4 mb-10 max-w-[56ch] text-lg text-muted">
            Click the lines AI helped with, or drag across them. The report counts exactly those and
            leaves the rest unknown.
          </p>
          <DeclareDemo />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-28 sm:px-6">
        <h2 className="mb-8 max-w-[22ch] text-2xl">Every answer comes with its source</h2>
        <ScreenGallery />
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <h2 className="text-2xl">Refactoring that has to prove itself</h2>
        <p className="mt-4 mb-10 max-w-[56ch] text-lg text-muted">
          An independent checker confirms that nothing changed except the listed edits. If it
          cannot, you never see the proposal.
        </p>
        <ProofDemo />
      </section>

      <section className="bg-sunken">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-[5fr_6fr]">
          <div
            aria-hidden
            className="min-w-0 overflow-clip font-mono text-xs leading-8 sm:text-sm sm:leading-8"
          >
            {sampleLines.map(({ number, text }) => (
              <div key={number} className="flex gap-4">
                <span className="w-6 text-right text-muted">{number}</span>
                <span className="relative">
                  <CodeLine text={text} />
                  <span className="absolute inset-0 overflow-clip">
                    <span className="erase absolute inset-x-0 inset-y-1.5 rounded-[4px] border border-line-strong bg-sunken hatched" />
                  </span>
                </span>
              </div>
            ))}
          </div>
          <div className="min-w-0">
            <h2 className="text-2xl">Your source is temporary</h2>
            <p className="mt-4 max-w-[48ch] text-lg text-muted">
              It is stored encrypted, then erased when it expires or as soon as you ask. Line
              numbers and counts remain. Your code does not.
            </p>
          </div>
        </div>
      </section>

      <section className="chrome">
        <div className="mx-auto grid max-w-7xl items-center gap-x-16 gap-y-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:py-28">
          <div>
            <h2 className="max-w-[12ch] text-3xl">Try it on a file you know</h2>
            <p className="mt-6 max-w-[38ch] text-lg text-muted">
              Paste some code or drop a file. You do not need an account.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <AnalyzeLink />
              <Link href="/languages" className="link inline-flex min-h-11 items-center">
                Compare the languages
              </Link>
            </div>
          </div>
          <table className="own-paper w-full bg-surface text-sm shadow-float">
            <caption className="sr-only">What works for each language</caption>
            <thead>
              <tr className="bg-sunken text-left text-muted">
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                  Language
                </th>
                <th scope="col" className="px-2 py-3 font-medium">
                  Report
                </th>
                <th scope="col" className="py-3 pr-4 pl-2 font-medium sm:pr-6">
                  Refactoring
                </th>
              </tr>
            </thead>
            <tbody>
              {languages.map(({ id, label, extensions, analysis, refactoring }) => (
                <tr key={id}>
                  <th scope="row" className="px-4 py-3.5 text-left font-semibold sm:px-6">
                    {label}{' '}
                    <span className="ml-1 font-mono text-xs font-normal text-muted max-sm:hidden">
                      {extensions[0]}
                    </span>
                  </th>
                  <td className="px-2 py-3.5">
                    <Works isWorking={analysis} />
                  </td>
                  <td className="py-3.5 pr-4 pl-2 sm:pr-6">
                    <Works isWorking={refactoring} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
