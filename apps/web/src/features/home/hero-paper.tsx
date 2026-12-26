'use client';

import { findingRules } from '@tracefold/contracts';
import Image from 'next/image';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import type { PaperScene, PaperView } from './paper-scene';
import { sampleFindings, sampleLines } from './sample';

const views: { id: PaperView; label: string; text: string }[] = [
  { id: 'all', label: 'Together', text: 'Three kinds of evidence, never blended into one score.' },
  { id: 'source', label: 'Source', text: 'Your code. It is parsed and never run.' },
  { id: 'declared', label: 'Declared', text: 'The lines an author marked as written with AI.' },
  { id: 'findings', label: 'Findings', text: 'Rules that matched, each tied to its line.' },
];

const content = {
  lines: sampleLines,
  declared: new Set([14, 15, 16, 17]),
  findings: new Map<number, string>(
    sampleFindings.map(({ line, rule }) => [line, findingRules[rule]?.title ?? rule]),
  ),
};

/**
 * The papers are drawn with WebGL, which loads after the page works. A picture
 * of them takes over where that is slow or not available.
 */
export function HeroPaper() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<PaperScene>(null);
  const [view, setView] = useState<PaperView>('all');
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    let isGone = false;
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    async function start() {
      try {
        const { createPaperScene } = await import('./paper-scene');
        if (isGone || !canvas.current) return;
        const created = await createPaperScene(canvas.current, content, isStill);
        if (isGone) return created.dispose();
        scene.current = created;
        setStatus('ready');
      } catch {
        if (!isGone) setStatus('failed');
      }
    }
    void start();
    return () => {
      isGone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => scene.current?.show(view), [view, status]);

  function follow(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    scene.current?.point(
      (event.clientX - box.left) / box.width - 0.5,
      (event.clientY - box.top) / box.height - 0.5,
    );
  }

  return (
    <div className="min-w-0">
      <div
        aria-hidden
        onPointerMove={follow}
        onPointerLeave={() => scene.current?.point(0, 0)}
        className="relative -mx-4 h-[24rem] sm:mx-0 sm:h-[30rem] lg:-mr-10 lg:h-[34rem]"
      >
        {status !== 'ready' && (
          <Image
            src="/screenshots/papers.png"
            alt=""
            width={1280}
            height={1280}
            sizes="(min-width: 1024px) 640px, 100vw"
            className={`pointer-events-none absolute -inset-y-12 left-0 h-[calc(100%+6rem)] w-full object-contain ${status === 'loading' ? 'late' : ''}`}
          />
        )}
        <canvas
          ref={canvas}
          data-ready={status === 'ready'}
          className="pointer-events-none absolute -inset-y-12 left-0 h-[calc(100%+6rem)] w-full"
        />
      </div>

      <fieldset className="relative mx-auto max-w-md">
        <legend className="sr-only">Sheet to look at</legend>
        <div className="grid grid-cols-4 border-b border-line">
          {views.map(({ id, label }) => (
            <label
              key={id}
              className="-mb-px grid min-h-11 cursor-pointer place-items-center border-b-3 border-transparent text-sm font-medium text-muted transition-colors duration-150 hover:text-ink has-checked:border-ink has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="layer"
                value={id}
                checked={view === id}
                onChange={() => setView(id)}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        <p role="status" className="mt-3 text-center text-sm text-muted">
          {views.find(({ id }) => id === view)?.text}
        </p>
      </fieldset>
    </div>
  );
}
