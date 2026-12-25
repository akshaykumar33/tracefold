'use client';

import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/button';
import { authApi } from '@/lib/auth-client';

export function ResendConfirmation({ email }: { email: string }) {
  const resend = useMutation({ mutationFn: () => authApi.resendConfirmation(email) });
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button disabled={resend.isPending} onClick={() => resend.mutate()}>
        Send the link again
      </Button>
      <p role="status" className="text-sm text-muted">
        {resend.isSuccess && 'Sent. Check your spam folder too.'}
        {resend.isError && resend.error.message}
      </p>
    </div>
  );
}
