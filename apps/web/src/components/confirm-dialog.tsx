'use client';

import { useMutation } from '@tanstack/react-query';
import { type ReactNode, useId, useRef } from 'react';
import { Button } from './button';
import { Notice } from './notice';

interface ConfirmDialogProps {
  trigger: ReactNode;
  /** Names the trigger when several look the same. */
  triggerLabel?: string;
  title: string;
  children: ReactNode;
  confirm: string;
  /** The way out, worded as what stays. */
  cancel: string;
  failure: string;
  disabled?: boolean;
  action: () => Promise<unknown>;
  onDone: () => void;
}

/** For what cannot be undone. The native dialog handles focus and Escape. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const run = useMutation({
    mutationFn: props.action,
    onSuccess: () => {
      dialog.current?.close();
      props.onDone();
    },
  });
  return (
    <>
      <Button
        variant="danger"
        aria-label={props.triggerLabel}
        onClick={() => {
          run.reset();
          dialog.current?.showModal();
        }}
      >
        {props.trigger}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-md border border-line bg-surface p-6 text-left text-ink"
      >
        <h2 id={titleId} className="text-lg">
          {props.title}
        </h2>
        <div className="mt-2 grid gap-4 text-sm text-muted">{props.children}</div>
        {run.isError && (
          <div className="mt-4">
            <Notice tone="error" title={props.failure}>
              {run.error.message}
            </Notice>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button onClick={() => dialog.current?.close()}>{props.cancel}</Button>
          <Button
            variant="danger"
            disabled={run.isPending || props.disabled}
            onClick={() => run.mutate()}
          >
            {run.isPending ? 'Working' : props.confirm}
          </Button>
        </div>
      </dialog>
    </>
  );
}
