'use client';

import { useQueryClient } from '@tanstack/react-query';
import { TrashIcon } from '@/components/icons';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { api } from '@/lib/api-client';

interface EraseSourceProps {
  analysisId: string;
  onErased: () => void;
}

export function EraseSource({ analysisId, onErased }: EraseSourceProps) {
  const queryClient = useQueryClient();
  async function erase() {
    await api.eraseSource(analysisId);
    queryClient.removeQueries({ queryKey: ['source', analysisId] });
    await Promise.all(
      ['analysis', 'refactoring'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
  }
  return (
    <ConfirmDialog
      trigger={
        <>
          <TrashIcon weight="bold" aria-hidden className="size-4" />
          Erase source
        </>
      }
      title="Erase the source now?"
      confirm="Erase source"
      cancel="Keep it"
      failure="The source was not erased"
      action={erase}
      onDone={onErased}
    >
      This removes the code you submitted and any refactored version of it. It cannot be undone. The
      report stays, because it contains only line numbers and counts.
    </ConfirmDialog>
  );
}
