import { useEffect } from 'react';

import { useToast } from '@marzi/ui-native';

import { onQueueRejected } from '../lib/offline-queue';

/**
 * Work queued offline that the server later refused for good — the task was
 * closed meanwhile, say — leaves the queue. This says so, wherever the
 * person is in the app, naming what was lost and why. Renders nothing.
 */
export function QueueRejectionToaster() {
  const toast = useToast();
  useEffect(
    () =>
      onQueueRejected(({ label, message }) =>
        toast.show({
          tone: 'danger',
          message: `${label ?? 'Something you did offline'} wasn’t sent: ${message}`,
        }),
      ),
    [toast],
  );
  return null;
}
