'use client';

import dynamic from 'next/dynamic';

const Loading = () => (
  <div role="status" className="grid h-full content-start gap-2.5 p-4 pl-14">
    <span className="sr-only">Loading the editor</span>
    {['w-2/5', 'w-3/5', 'w-1/2', 'w-1/4', 'w-3/5', 'w-2/5'].map((width, index) => (
      <span key={index} aria-hidden className={`h-3 rounded-md bg-line ${width}`} />
    ))}
  </div>
);

/** Monaco needs a browser and is large, so it loads after the page. */
export const CodeEditor = dynamic(() => import('./code-editor'), { ssr: false, loading: Loading });
export const DiffViewer = dynamic(() => import('./diff-viewer'), { ssr: false, loading: Loading });
