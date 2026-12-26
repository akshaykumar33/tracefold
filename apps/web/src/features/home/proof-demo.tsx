'use client';

import { CheckIcon, CircleDashedIcon, MinusIcon } from '@/components/icons';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Button } from '@/components/button';
import { checkLabels } from '../report/check-labels';
import { CodeLine } from './code-line';
import { sampleChecks } from './sample';

const shared = [
  { id: 'def', text: 'def can_publish(user, roles, draft):' },
  { id: 'comment', text: '    # Owners may always publish.' },
];
const submitted = [
  ...shared,
  { id: 'if', text: '    if user.role in roles:' },
  { id: 'true', text: '        return True' },
  { id: 'else', text: '    else:' },
  { id: 'false', text: '        return False' },
];
const proposed = [...shared, { id: 'return', text: '    return user.role in roles' }];

const waiting = { icon: CircleDashedIcon, label: 'Waiting', color: 'text-muted' };
const outcomes = {
  passed: { icon: CheckIcon, label: 'Passed', color: 'text-success' },
  failed: { icon: MinusIcon, label: 'Failed', color: 'text-danger' },
  not_run: { icon: MinusIcon, label: 'Not run', color: 'text-muted' },
};
const move = { type: 'spring', stiffness: 260, damping: 30 } as const;

export function ProofDemo() {
  const [isProposed, setProposed] = useState(false);
  const lines = isProposed ? proposed : submitted;
  return (
    <div className="grid items-stretch gap-4 lg:grid-cols-[3fr_2fr]">
      <div className="panel folded flex min-w-0 flex-col justify-between">
        <div
          role="region"
          aria-label="Example code"
          tabIndex={0}
          className="relative h-60 overflow-x-auto p-6 font-mono text-xs leading-8 outline-offset-[-2px] sm:text-sm"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {lines.map(({ id, text }) => (
              <motion.div
                key={id}
                layout="position"
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={move}
                className={id === 'return' ? 'w-fit bg-accent-wash pr-3' : 'w-fit'}
              >
                <CodeLine text={text} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-line bg-sunken p-4">
          <Button
            variant={isProposed ? 'secondary' : 'primary'}
            onClick={() => setProposed(!isProposed)}
          >
            {isProposed ? 'Show the original' : 'Simplify this'}
          </Button>
          <p role="status" className="text-sm text-muted">
            {isProposed ? 'Six lines became three.' : 'The code as submitted.'}
          </p>
        </div>
      </div>
      <ul aria-label="Checks on the proposal" className="panel grid content-center gap-1 p-6">
        {sampleChecks.map(({ check, status }, index) => {
          const { icon: Icon, label, color } = isProposed ? outcomes[status] : waiting;
          return (
            <li key={check} className="flex min-h-9 items-center gap-3 text-sm">
              <motion.span
                key={label}
                initial={{ scale: 0.4 }}
                animate={{ scale: 1 }}
                transition={{ ...move, delay: isProposed ? index * 0.05 : 0 }}
                className={`shrink-0 ${color}`}
              >
                <Icon weight="duotone" aria-hidden className="size-5" />
              </motion.span>
              <span className="flex-1">{checkLabels[check]}</span>
              <span className={`font-medium ${color}`}>{label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
