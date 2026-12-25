import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'API guide',
  description: 'Submit code, read reports and propose refactorings from your own programs.',
  alternates: { canonical: '/docs/api' },
};

const base = new URL('/api/v1', siteUrl()).href;

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{title}</h2>
      {children}
    </section>
  );
}

function Example({ label, children }: { label: string; children: string }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label={label}
      className="overflow-x-auto rounded-md border border-line bg-sunken p-4 font-mono text-sm"
    >
      <code>{children}</code>
    </pre>
  );
}

const answers = [
  ['401', 'The key is wrong, has expired or was revoked.'],
  ['402', 'The plan of the workspace is used up.'],
  ['403', 'The key, or your role, does not allow this.'],
  ['404', 'It does not exist, or it belongs to another workspace.'],
  ['429', 'Too many requests. Wait as many seconds as Retry-After says.'],
  ['503', 'Tracefold is busy. Wait as many seconds as Retry-After says.'],
];

export default function ApiGuidePage() {
  return (
    <article className="mx-auto max-w-[75ch] px-4 py-12 sm:px-6">
      <h1 className="text-2xl">API guide</h1>
      <p className="mt-4 text-lg text-muted">
        Submit code, read reports and propose refactorings from your own programs.
      </p>
      <div className="mt-10 grid gap-10">
        <Topic title="Get a key">
          <p>
            Sign in, open your{' '}
            <Link href="/workspace" className="link">
              workspace page
            </Link>{' '}
            and create an API key. You see it once, so store it like a password. Send it with every
            request:
          </p>
          <Example label="Check a key">
            {`export TRACEFOLD_KEY='paste your key here'

curl -s ${base}/usage \\
  -H "Authorization: Bearer $TRACEFOLD_KEY"`}
          </Example>
          <p>
            A key works in the workspace it was made in. It can never do more than your role allows,
            and it stops working when you leave. Keys cannot manage members, settings or other keys.
          </p>
        </Topic>
        <Topic title="Submit code">
          <Example label="Submit code">
            {`curl -s ${base}/analyses \\
  -H "Authorization: Bearer $TRACEFOLD_KEY" \\
  -H 'Content-Type: application/json' \\
  -H 'Idempotency-Key: my-first-analysis' \\
  -d '{"language":"python","source":"def f(x):\\n    return x\\n"}'`}
          </Example>
          <p>
            This needs a key that can submit. The reply has an <code>id</code> and arrives before
            the work is done. If you lose the reply, send the same request again with the same{' '}
            <code>Idempotency-Key</code> within 24 hours, and you get the first result, not a second
            analysis.
          </p>
        </Topic>
        <Topic title="Read the report">
          <Example label="Read the report">
            {`curl -s ${base}/analyses/$ANALYSIS_ID \\
  -H "Authorization: Bearer $TRACEFOLD_KEY"`}
          </Example>
          <p>
            Ask again every second or two until <code>status</code> is <code>SUCCEEDED</code>,{' '}
            <code>FAILED</code>, <code>CANCELLED</code> or <code>EXPIRED</code>. A finished analysis
            has a <code>report</code>.
          </p>
        </Topic>
        <Topic title="Propose a refactoring">
          <Example label="Propose a refactoring">
            {`curl -s ${base}/analyses/$ANALYSIS_ID/refactorings \\
  -H "Authorization: Bearer $TRACEFOLD_KEY" \\
  -H 'Content-Type: application/json' \\
  -d '{"mode":"minimal"}'`}
          </Example>
          <p>
            This works for finished Python analyses while their source is kept. Read the result from{' '}
            <code>/refactorings/</code> and its <code>id</code>, in the same way as a report.
          </p>
        </Topic>
        <Topic title="When a request is refused">
          <p>
            Errors have a <code>code</code> that stays the same and a <code>message</code> for
            people, which may change. Include the <code>request_id</code> when you report a problem.
          </p>
          <dl className="grid gap-3">
            {answers.map(([status, meaning]) => (
              <div key={status} className="flex gap-4">
                <dt className="font-mono font-semibold">{status}</dt>
                <dd className="text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
        </Topic>
        <Topic title="Every endpoint">
          <p>
            The{' '}
            <a className="link" href="/api/v1/openapi.json">
              OpenAPI document
            </a>{' '}
            describes every request and reply, and many tools can generate a client from it.
          </p>
        </Topic>
      </div>
    </article>
  );
}
