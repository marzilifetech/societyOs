import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import { api } from '../lib/api';

/**
 * Cancel a service request after a confirmation prompt, from Home's list:
 * it asks first, reports failures and ignores taps while a cancel is already
 * in flight. (The tracker has its own sheet, which reports a failure inside
 * it rather than in a pop-up.)
 */
export function useCancelServiceRequest(opts: { onCancelled?: (id: string) => void } = {}) {
  const qc = useQueryClient();

  const mutation = useMutation({
    mutationFn: (id: string) => api.patch(`/service-requests/${id}/cancel`, {}),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['my-service-requests'] });
      qc.invalidateQueries({ queryKey: ['service-request', id] });
      opts.onCancelled?.(id);
    },
    onError: (err: Error) => Alert.alert('Error', err.message || 'Could not cancel request.'),
  });

  const confirmCancel = (id: string) => {
    if (mutation.isPending) return;
    Alert.alert('Cancel request?', 'Are you sure you want to cancel this request?', [
      { text: 'No', style: 'cancel' },
      { text: 'Yes, Cancel', style: 'destructive', onPress: () => mutation.mutate(id) },
    ]);
  };

  return {
    confirmCancel,
    isPending: mutation.isPending,
    /** The request currently being cancelled, if any. */
    pendingId: mutation.isPending ? mutation.variables : undefined,
  };
}
