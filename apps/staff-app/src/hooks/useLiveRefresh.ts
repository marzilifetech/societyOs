import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { subscribe } from '../lib/socket';

/**
 * Refetch `queryKey` whenever the server sends `event` on the realtime
 * connection, so an open screen updates the moment something changes instead
 * of polling every few seconds. Keep a slow `refetchInterval` on the query as
 * the fallback for a dropped connection.
 */
export function useLiveRefresh(event: string, queryKey: QueryKey, enabled = true): void {
  const qc = useQueryClient();
  // The key is usually an inline array; holding it in a ref keeps a new array
  // on every render from resubscribing.
  const keyRef = useRef(queryKey);
  keyRef.current = queryKey;

  useEffect(() => {
    if (!enabled) return undefined;
    return subscribe(event, () => {
      void qc.invalidateQueries({ queryKey: keyRef.current });
    });
  }, [event, enabled, qc]);
}
