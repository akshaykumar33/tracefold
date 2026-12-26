import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Methodology',
  description:
    'How Tracefold separates declared, recorded and estimated AI use, and how refactorings are checked.',
  alternates: { canonical: '/methodology' },
};

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{title}</h2>
      {children}
    </section>
  );
}

export default function MethodologyPage() {
  return (
    <article className="mx-auto max-w-[70ch] px-4 py-12 sm:px-6">
      <h1 className="text-2xl">How we decide what to say</h1>
      <p className="mt-4 text-lg text-muted">
        A tool that guesses about authorship can cost someone a grade or a job. We would rather
        leave a field empty.
      </p>
      <div className="mt-10 grid gap-10">
        <Topic title="Why there is no AI score yet">
          <p>
            A detector is only useful if we know how often it accuses people wrongly, for each
            language and for each kind of code. We have not trained or tested such a model, so every
            report says the likelihood is not available.
          </p>
          <p>
            Before a model is switched on for a language, its limits for false positives,
            calibration and coverage will be written down first, then tested on code it has never
            seen. A language that misses its limits stays off.
          </p>
        </Topic>
        <Topic title="Four answers, kept apart">
          <dl className="grid gap-4">
            {[
              [
                'Declared',
                'What the person submitting the code states about it. We do not verify it.',
              ],
              [
                'Recorded',
                'What an editor or repository logged as it happened. No integration exists yet.',
              ],
              [
                'Model likelihood',
                'A statistical estimate. It is never proof of who wrote something.',
              ],
              ['Unknown', 'Everything else. Silence is not counted as human or as AI.'],
            ].map(([term, text]) => (
              <div key={term}>
                <dt className="font-semibold">{term}</dt>
                <dd className="text-muted">{text}</dd>
              </div>
            ))}
          </dl>
          <p>
            They answer different questions, so adding them into one percentage would produce a
            number that means nothing.
          </p>
        </Topic>
        <Topic title="Structure is not a clue">
          <p>
            Complexity, naming, comments and repetition are reported because they help you improve
            code. Tidy formatting or long names do not show that a machine was involved, and we do
            not hint that they do.
          </p>
        </Topic>
        <Topic title="How a refactoring is checked">
          <p>
            One program proposes the edits. A second one, written separately and using Python&apos;s
            own parser, reduces both versions to a normal form in which each listed edit disappears.
            If anything else differs, or a comment is missing, the proposal is withheld.
          </p>
          <p>
            That is an argument from structure, not from running your code. We do not execute
            submissions, so type checks and tests are shown as not run. Code that inspects its own
            source or bytecode can still tell the versions apart.
          </p>
          <p>
            Where it is offered, the mode with AI asks a language model for clearer variable names
            and short descriptions. The model never edits your code. Our program applies the words
            it can use, and the same check confirms the result. Descriptions are marked for your
            review, because no check can tell whether a sentence is true.
          </p>
        </Topic>
        <Topic title="What happens to your code">
          <p>
            It is encrypted before it is stored and erased when it expires, or when you ask. Reports
            hold line numbers and counts, never text from your files, not even a function name. We
            do not train on submissions. It stays on our servers unless you choose the refactoring
            mode with AI, which sends it to the company named beside that choice. Erasing it here
            does not erase it there.
          </p>
        </Topic>
        <p>
          <Link href="/analyze" className="link">
            Analyze code
          </Link>
        </p>
      </div>
    </article>
  );
}
