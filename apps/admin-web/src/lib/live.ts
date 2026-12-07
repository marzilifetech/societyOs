'use client';

import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

import { BASE_URL, readAdminToken } from '@/lib/api';
import { createRealtime, socketUrlFor } from '@/lib/realtime';

let instance: ReturnType<typeof createRealtime> | null = null;

/** One connection for the whole console, made on first use in the browser. */
function realtime() {
  instance ??= createRealtime({
    url: socketUrlFor(BASE_URL),
    getToken: readAdminToken,
    connect: (url, options) => io(url, options),
  });
  return instance;
}

/**
 * Refetch `queryKey` the moment the server sends `event`, so an open page
 * updates at once instead of polling every few seconds. Keep a slow
 * `refetchInterval` on the query as the fallback for a dropped connection.
 */
export function useLiveRefresh(event: string, queryKey: QueryKey, enabled = true): void {
  const qc = useQueryClient();
  // Usually an inline array; a ref keeps a new array each render from
  // resubscribing.
  const keyRef = useRef(queryKey);
  keyRef.current = queryKey;

  useEffect(() => {
    if (!enabled) return undefined;
    return realtime().subscribe(event, () => {
      void qc.invalidateQueries({ queryKey: keyRef.current });
    });
  }, [event, enabled, qc]);
}
