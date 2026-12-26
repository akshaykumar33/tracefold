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
    <div className="panel folded grid lg:grid-cols-[7fr_5fr]">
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
      <div className="flex flex-col border-t border-line lg:border-t-0 lg:border-l">
        <div aria-hidden className="flex h-14 border-b border-line lg:mr-9">
          {sampleLines.map(({ number }) => (
            <span
              key={number}
              className="relative flex-1 overflow-hidden border-line not-first:border-l hatched"
            >
              <span
                className={`absolute inset-0 origin-bottom bg-declared transition-transform duration-200 ${declared.has(number) ? '' : 'scale-y-0'}`}
              />
            </span>
          ))}
        </div>
        <div role="status" className="grid flex-1">
          <dl className="grid grid-cols-2 lg:grid-cols-1">
            {[
              {
                name: 'Declared',
                value: count,
                text: 'You said AI helped here.',
                paper: 'on-canary',
              },
              {
                name: 'Unknown',
                value: unknown,
                text: 'Nobody has said. That is not “human”.',
                paper: 'bg-sunken',
              },
            ].map(({ name, value, text, paper }) => (
              <div key={name} className={`flex flex-col justify-center p-5 sm:p-7 ${paper}`}>
                <dt className="text-sm font-medium text-muted">{name}</dt>
                <dd>
                  <span className="mr-1.5 figure text-3xl">{value}</span>{' '}
                  <span className="text-sm text-muted">
                    of {sampleLines.length} lines. {text}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <Button
          className="m-4 self-start"
          disabled={count === 0}
          onClick={() => setDeclared(new Set())}
        >
          Clear the marks
        </Button>
      </div>
    </div>
  );
}
