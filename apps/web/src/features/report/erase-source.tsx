'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { api } from '@/lib/api-client';

export function EraseSource({
  analysisId,
  onErased,
}: {
  analysisId: string;
  onErased: () => void;
}) {
  // The native dialog traps focus, closes on Escape and restores focus.
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const erase = useMutation({
    mutationFn: () => api.eraseSource(analysisId),
    onSuccess: async () => {
      dialog.current?.close();
      queryClient.removeQueries({ queryKey: ['source', analysisId] });
      await Promise.all(
        ['analysis', 'refactoring'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      onErased();
    },
  });
  return (
    <>
      <Button variant="danger" onClick={() => dialog.current?.showModal()}>
        <Trash2 aria-hidden className="size-4" />
        Erase source
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="erase-title"
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-md border border-line bg-surface p-6 text-ink"
      >
        <h2 id="erase-title" className="text-lg">
          Erase the source now?
        </h2>
        <p className="mt-2 text-sm text-muted">
          This removes the code you submitted and any refactored version of it. It cannot be undone.
          The report stays, because it contains only line numbers and counts.
        </p>
        {erase.isError && (
          <div className="mt-4">
            <Notice tone="error" title="The source was not erased">
              {erase.error.message}
            </Notice>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button onClick={() => dialog.current?.close()}>Keep it</Button>
          <Button variant="danger" disabled={erase.isPending} onClick={() => erase.mutate()}>
            {erase.isPending ? 'Erasing' : 'Erase source'}
          </Button>
        </div>
      </dialog>
    </>
  );
}
