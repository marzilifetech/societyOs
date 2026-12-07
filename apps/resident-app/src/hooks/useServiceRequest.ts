import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import type { ConfirmDialogProps } from '@marzi/ui-core';
import { useToast } from '@marzi/ui-native';

import { api } from '../lib/api';

/**
 * Cancel a service request after a confirmation, from Home's list: it asks
 * first, reports failures and ignores taps while a cancel is already in
 * flight. (The tracker has its own sheet, which reports a failure inside it.)
 *
 * The question is the app's own ConfirmDialog — render
 * `<ConfirmDialog {...cancelDialog} />` — and a failure is a toast, not a
 * system Alert that ignores senior mode and blocks the screen.
 */
export function useCancelServiceRequest(opts: { onCancelled?: (id: string) => void } = {}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [askingFor, setAskingFor] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (id: string) => api.patch(`/service-requests/${id}/cancel`, {}),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['my-service-requests'] });
      qc.invalidateQueries({ queryKey: ['service-request', id] });
      opts.onCancelled?.(id);
    },
    onError: (err: Error) =>
      toast.show({
        message: `Couldn’t cancel. ${err.message || 'Please try again.'}`,
        tone: 'danger',
      }),
  });

  const confirmCancel = (id: string) => {
    if (mutation.isPending) return;
    setAskingFor(id);
  };

  const cancelDialog: ConfirmDialogProps = {
    visible: askingFor !== null,
    title: 'Cancel this request?',
    body: 'It will be withdrawn, and no one will be sent for it.',
    confirmLabel: 'Yes, cancel it',
    cancelLabel: 'Keep it',
    destructive: true,
    onConfirm: () => {
      const id = askingFor;
      setAskingFor(null);
      if (id) mutation.mutate(id);
    },
    onCancel: () => setAskingFor(null),
  };

  return {
    confirmCancel,
    cancelDialog,
    isPending: mutation.isPending,
    /** The request currently being cancelled, if any. */
    pendingId: mutation.isPending ? mutation.variables : undefined,
  };
}
