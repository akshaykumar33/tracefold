'use client';

import { findingRules } from '@tracefold/contracts';
import { CircleAlert } from 'lucide-react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { type PointerEvent, type ReactNode, useState } from 'react';
import { CodeLine } from './code-line';
import { sampleFindings, sampleLines } from './sample';

const views = [
  { id: 'all', label: 'Together', text: 'Three layers of evidence, never blended into one score.' },
  { id: 'source', label: 'Source', text: 'Your code. It is parsed and never run.' },
  { id: 'declared', label: 'Declared', text: 'The lines an author marked as written with AI.' },
  { id: 'findings', label: 'Findings', text: 'Rules that matched, each tied to its line.' },
] as const;
type View = (typeof views)[number]['id'];
type Layer = Exclude<View, 'all'>;

const isDeclared = (line: number) => line >= 14 && line <= 17;
const depth: Record<Layer, number> = { source: -1, declared: 0, findings: 1 };
const spring = { type: 'spring', stiffness: 170, damping: 24 } as const;

/** One sheet. All sheets share the same rows, so the layers line up. */
function Sheet({ layer, view, children }: { layer: Layer; view: View; children: ReactNode }) {
  const isApart = view === 'all';
  const isHidden = !isApart && view !== layer && layer !== 'source';
  return (
    <motion.div
      initial={false}
      animate={{
        x: isApart ? depth[layer] * 26 : 0,
        y: isApart ? depth[layer] * -30 : 0,
        z: isApart ? depth[layer] * 70 : depth[layer] * 2,
        opacity: isHidden ? 0 : 1,
      }}
      transition={spring}
      className={`absolute inset-0 rounded-lg border py-4 font-mono text-[0.6875rem] leading-6 sm:text-xs sm:leading-7 ${
        layer === 'source'
          ? 'border-line bg-surface shadow-float'
          : 'border-line-strong bg-surface/25 shadow-raised'
      }`}
    >
      {children}
    </motion.div>
  );
}

export function LayerStack() {
  const [view, setView] = useState<View>('all');
  // Outside React's state, so following the pointer never renders again.
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smooth = { stiffness: 120, damping: 20 };
  const turn = useSpring(useTransform(pointerX, [-0.5, 0.5], [-6, 6]), smooth);
  const tilt = useSpring(useTransform(pointerY, [-0.5, 0.5], [5, -5]), smooth);

  function follow(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - box.left) / box.width - 0.5);
    pointerY.set((event.clientY - box.top) / box.height - 0.5);
  }
  function rest() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <div className="min-w-0">
      <div
        aria-hidden
        onPointerMove={follow}
        onPointerLeave={rest}
        className="grid h-[25rem] place-items-center perspective-[1400px] sm:h-[30rem]"
      >
        <motion.div
          style={{ rotateX: tilt, rotateY: turn }}
          className="h-80 w-[min(17rem,72vw)] transform-3d sm:h-[23rem] sm:w-[25rem]"
        >
          <motion.div
            initial={false}
            animate={
              view === 'all'
                ? { rotateX: 20, rotateY: -22, scale: 0.9 }
                : { rotateX: 0, rotateY: 0, scale: 1 }
            }
            transition={spring}
            className="relative size-full transform-3d"
          >
            <Sheet layer="source" view={view}>
              {sampleLines.map(({ number, text }) => (
                <div key={number} className="flex gap-4 overflow-hidden px-4">
                  <span className="text-muted">{number}</span>
                  <CodeLine text={text} />
                </div>
              ))}
            </Sheet>
            <Sheet layer="declared" view={view}>
              {sampleLines.map(({ number }) => (
                <div
                  key={number}
                  className={`h-6 border-l-4 sm:h-7 ${isDeclared(number) ? 'border-declared bg-declared/30' : 'border-transparent'}`}
                />
              ))}
            </Sheet>
            <Sheet layer="findings" view={view}>
              {sampleLines.map(({ number }) => {
                const finding = sampleFindings.find(({ line }) => line === number);
                return (
                  <div key={number} className="flex h-6 items-center justify-end px-3 sm:h-7">
                    {finding && (
                      <span className="flex items-center gap-1.5 rounded-md border border-danger bg-danger-wash px-2 font-sans leading-5 font-semibold text-danger sm:leading-6">
                        <CircleAlert className="size-3.5" />
                        {findingRules[finding.rule]?.title}
                      </span>
                    )}
                  </div>
                );
              })}
            </Sheet>
          </motion.div>
        </motion.div>
      </div>

      <fieldset className="mx-auto max-w-md">
        <legend className="sr-only">Layer to look at</legend>
        <div className="grid grid-cols-4 rounded-md border border-line bg-sunken p-1">
          {views.map(({ id, label }) => (
            <label
              key={id}
              className="relative grid min-h-11 place-items-center rounded-[6px] text-xs font-medium has-focus-visible:outline-2 has-focus-visible:outline-accent sm:text-sm"
            >
              <input
                type="radio"
                name="layer"
                value={id}
                checked={view === id}
                onChange={() => setView(id)}
                className="sr-only"
              />
              {view === id && (
                <motion.span
                  layoutId="layer-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-[6px] border border-line bg-surface shadow-raised"
                />
              )}
              <span className="relative">{label}</span>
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
