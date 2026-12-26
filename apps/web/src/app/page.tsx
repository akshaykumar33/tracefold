import { languages } from '@tracefold/contracts';
import { ArrowRightIcon } from '@/components/icons';
import Image from 'next/image';
import Link from 'next/link';
import { buttonClass } from '@/components/button';
import { CodeLine } from '@/features/home/code-line';
import { DeclareDemo } from '@/features/home/declare-demo';
import { HeroPaper } from '@/features/home/hero-paper';
import { ProofDemo } from '@/features/home/proof-demo';
import { sampleLines } from '@/features/home/sample';

/** Only the visible one is downloaded, because both load lazily. */
const screenshots = [
  { theme: 'light', className: 'dark:hidden' },
  { theme: 'dark', className: 'hidden dark:block' },
];

const AnalyzeLink = () => (
  <Link href="/analyze" className={buttonClass()}>
    Analyze code
    <ArrowRightIcon weight="bold" aria-hidden className="size-4" />
  </Link>
);

export default function HomePage() {
  return (
    <div className="overflow-x-clip">
      <section className="on-cobalt">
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

      <section className="mx-auto max-w-7xl px-4 pt-8 pb-28 sm:px-6">
        <h2 className="mx-auto max-w-[22ch] text-center text-2xl">
          Every answer on one page, with its source
        </h2>
        <div className="settle relative mx-auto mt-16 max-w-6xl">
          <span aria-hidden className="absolute inset-0 -rotate-[2.2deg] bg-carnation" />
          <span aria-hidden className="absolute inset-0 rotate-[1.6deg] bg-canary" />
          {screenshots.map(({ theme, className }) => (
            <Image
              key={theme}
              src={`/screenshots/report-${theme}.png`}
              alt="A Tracefold report: 12 of 28 lines declared as AI-assisted, 16 unknown, no model score, and five findings listed beside the code."
              width={1280}
              height={860}
              sizes="(min-width: 1152px) 1152px, 100vw"
              className={`relative h-auto w-full border border-line shadow-float ${className}`}
            />
          ))}
        </div>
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

      <section className="on-cobalt">
        <div className="mx-auto max-w-7xl border-b border-line px-4 py-24 sm:px-6 lg:py-32">
          <h2 className="text-3xl">Try it on a file you know</h2>
          <ul className="mt-10 flex max-w-4xl flex-wrap gap-2">
            {languages.map(({ id, label, extensions }) => (
              <li
                key={id}
                className="flex items-baseline gap-2 rounded-md border border-line px-4 py-2 font-semibold"
              >
                {label}
                <span className="font-mono text-xs font-normal text-muted">{extensions[0]}</span>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
            <AnalyzeLink />
            <Link href="/languages" className="link inline-flex min-h-11 items-center">
              See what each language supports
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
