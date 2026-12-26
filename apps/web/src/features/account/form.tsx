'use client';

import { useMutation } from '@tanstack/react-query';
import type { ReactNode, SubmitEvent } from 'react';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { useIsHydrated } from '@/lib/browser-state';

interface FormProps {
  submit: string;
  failure: string;
  /** Receives the trimmed text of each named field. */
  action: (value: (name: string) => string, form: HTMLFormElement) => Promise<unknown>;
  onDone?: () => void;
  /** Shown once it has worked, for forms that stay on screen. */
  success?: string;
  variant?: 'primary' | 'secondary';
  children: ReactNode;
}

/** Keeps what was typed when something goes wrong, and says why. */
export function Form(props: FormProps) {
  const send = useMutation({
    mutationFn: (form: HTMLFormElement) => {
      const values = new FormData(form);
      const value = (name: string) => {
        const text = values.get(name);
        return typeof text !== 'string' ? '' : /password/i.test(name) ? text : text.trim();
      };
      return props.action(value, form);
    },
    onSuccess: () => props.onDone?.(),
  });
  const isHydrated = useIsHydrated();
  return (
    <form
      // Should the browser ever send it, a password must not end up in the address.
      method="post"
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!send.isPending) send.mutate(event.currentTarget);
      }}
      className="grid gap-5"
    >
      {props.children}
      {send.isError && (
        <Notice tone="error" title={props.failure}>
          {send.error.message}
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="submit"
          variant={props.variant ?? 'primary'}
          disabled={!isHydrated || send.isPending}
        >
          {send.isPending ? 'Working' : props.submit}
        </Button>
        {props.success && (
          <p role="status" className="text-sm text-success">
            {send.isSuccess && props.success}
          </p>
        )}
      </div>
    </form>
  );
}
