import Image from 'next/image';
import Link from 'next/link';
import { buttonClass } from '@/components/button';

const BEFORE = `def can_publish(user, roles):
    # Owners may always publish.
    if user.role in roles:
        return True
    else:
        return False`;

const AFTER = `def can_publish(user, roles):
    # Owners may always publish.
    return user.role in roles`;

/** Only the visible one is downloaded, because both load lazily. */
const screenshots = [
  { theme: 'light', className: 'dark:hidden' },
  { theme: 'dark', className: 'hidden dark:block' },
];

const measures = [
  {
    name: 'Declared',
    text: 'What the author says. Mark the lines AI helped with and the report counts exactly those.',
    swatch: 'bg-declared',
  },
  {
    name: 'Unknown',
    text: 'Everything nobody has accounted for. It is shown as unknown, never as human.',
    swatch: 'hatched',
  },
  {
    name: 'Model likelihood',
    text: 'Shown only when a model has passed published tests for that language. None has yet.',
    swatch: '',
  },
];

export default function HomePage() {
  return (
    <>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pt-12 pb-16 sm:px-6 lg:grid-cols-[5fr_7fr] lg:pt-16">
        <div>
          <h1 className="text-2xl sm:text-3xl">Evidence about code, without guesses</h1>
          <p className="mt-5 max-w-[45ch] text-lg text-muted">
            Tracefold measures structure, records declared AI use and checks every refactoring it
            proposes. It never invents a score.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/analyze" className={buttonClass()}>
              Analyze code
            </Link>
            <Link href="/methodology" className={buttonClass('secondary')}>
              Read the method
            </Link>
          </div>
        </div>
        <div>
          {screenshots.map(({ theme, className }) => (
            <Image
              key={theme}
              src={`/screenshots/report-${theme}.png`}
              alt="A Tracefold report: 12 of 28 lines declared as AI-assisted, 16 unknown, no model score, and five findings listed beside the code."
              width={1280}
              height={860}
              sizes="(min-width: 1024px) 58vw, 100vw"
              className={`h-auto w-full rounded-md border border-line ${className}`}
            />
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 className="max-w-[24ch] text-2xl">One percentage would hide the answer</h2>
          <dl className="mt-10 grid gap-10 lg:grid-cols-[1fr_1fr_1.4fr]">
            {measures.map(({ name, text, swatch }) => (
              <div key={name}>
                <span
                  aria-hidden
                  className={`block h-3 rounded-md border border-line-strong ${swatch}`}
                />
                <dt className="mt-4 text-lg font-semibold">{name}</dt>
                <dd className="mt-1 max-w-[40ch] text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <h2 className="text-2xl">Refactoring that has to prove itself</h2>
        <p className="mt-3 max-w-[60ch] text-muted">
          A second, independent checker must confirm that nothing changed except the edits listed.
          If it cannot, you never see the proposal.
        </p>
        <div className="mt-8 grid overflow-hidden rounded-md border border-line md:grid-cols-2">
          {[
            ['Submitted', BEFORE],
            ['Proposed', AFTER],
          ].map(([label, code]) => (
            <figure key={label} className="min-w-0 bg-surface p-5 odd:bg-sunken">
              <figcaption className="text-sm font-semibold">{label}</figcaption>
              <pre className="mt-3 overflow-x-auto font-mono text-sm" tabIndex={0}>
                <code>{code}</code>
              </pre>
            </figure>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="max-w-[60ch] border-l-4 border-accent pl-6">
          <h2 className="text-xl">Your source is temporary</h2>
          <p className="mt-3 text-muted">
            It is parsed but never run, stored encrypted, and erased when it expires or as soon as
            you ask. Reports hold line numbers and counts, not your code.
          </p>
          <p className="mt-4">
            <Link href="/languages" className="link">
              See what each language supports
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}
