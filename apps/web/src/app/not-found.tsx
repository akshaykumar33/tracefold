import Link from 'next/link';
import { buttonClass } from '@/components/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <h1 className="text-2xl">Page not found</h1>
      <p className="mt-3 max-w-[60ch] text-muted">
        The address may be mistyped, or the page moved.
      </p>
      <Link href="/analyze" className={`mt-8 ${buttonClass()}`}>
        Analyze code
      </Link>
    </div>
  );
}
