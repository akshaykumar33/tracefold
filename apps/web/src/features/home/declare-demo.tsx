'use client';

import { type MouseEvent, type PointerEvent, useRef, useState } from 'react';
import { Button } from '@/components/button';
import { CodeLine } from './code-line';
import { sampleLines } from './sample';

/** The same count the report makes: what was declared, and what was not. */
export function DeclareDemo() {
  const [declared, setDeclared] = useState<ReadonlySet<number>>(new Set([14, 15, 16, 17]));
  // What dragging does to each line it crosses.
  const isMarking = useRef(true);

  function mark(line: number, isDeclared: boolean) {
    setDeclared((current) => {
      const next = new Set(current);
      if (isDeclared) next.add(line);
      else next.delete(line);
      return next;
    });
  }
  function press(event: PointerEvent, line: number) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    isMarking.current = !declared.has(line);
    mark(line, isMarking.current);
  }
  function cross(event: PointerEvent, line: number) {
    if (event.pointerType === 'mouse' && event.buttons === 1) mark(line, isMarking.current);
  }
  function click(event: MouseEvent, line: number) {
    // A mouse already acted when it was pressed. Keys and touch act here.
    if ((event.nativeEvent as globalThis.PointerEvent).pointerType !== 'mouse') {
      mark(line, !declared.has(line));
    }
  }

  const count = declared.size;
  const unknown = sampleLines.length - count;
  return (
    <div className="panel grid shadow-float lg:grid-cols-[7fr_5fr]">
      <div
        role="group"
        aria-label="Lines written with help from AI"
        className="min-w-0 py-3 font-mono text-xs select-none sm:text-sm"
      >
        {sampleLines.map(({ number, text }) => {
          const isOn = declared.has(number);
          return (
            <button
              key={number}
              type="button"
              aria-pressed={isOn}
              onPointerDown={(event) => press(event, number)}
              onPointerEnter={(event) => cross(event, number)}
              onClick={(event) => click(event, number)}
              className={`flex h-8 w-full items-center gap-4 overflow-hidden border-l-4 px-4 text-left transition-colors duration-150 outline-offset-[-2px] ${
                isOn
                  ? 'border-declared bg-declared-wash'
                  : 'border-transparent hover:border-line-strong hover:bg-sunken'
              }`}
            >
              <span className="text-muted">{number}</span>
              <CodeLine text={text} />
            </button>
          );
        })}
      </div>
      <div className="flex flex-col justify-between gap-8 border-t border-line bg-sunken p-6 sm:p-8 lg:border-t-0 lg:border-l">
        <div>
          <div aria-hidden className="flex h-10 gap-1">
            {sampleLines.map(({ number }) => (
              <span
                key={number}
                className="relative flex-1 overflow-hidden rounded-[4px] border border-line-strong hatched"
              >
                <span
                  className={`absolute inset-0 origin-bottom bg-declared transition-transform duration-200 ${declared.has(number) ? '' : 'scale-y-0'}`}
                />
              </span>
            ))}
          </div>
          <div role="status">
            <dl className="mt-6 grid grid-cols-2 gap-6">
              {[
                { name: 'Declared', value: count, text: 'You said AI helped here.' },
                { name: 'Unknown', value: unknown, text: 'Nobody has said. That is not “human”.' },
              ].map(({ name, value, text }) => (
                <div key={name}>
                  <dt className="text-sm font-medium text-muted">{name}</dt>
                  <dd>
                    <span className="text-2xl font-bold tracking-tight tabular-nums">{value}</span>{' '}
                    <span className="text-sm text-muted">
                      of {sampleLines.length} lines. {text}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <Button
          className="justify-self-start self-start"
          disabled={count === 0}
          onClick={() => setDeclared(new Set())}
        >
          Clear the marks
        </Button>
      </div>
    </div>
  );
}
