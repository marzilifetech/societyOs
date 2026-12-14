import { clearQueue, setAuthBlocked } from './offline-queue';
import { useAuthStore } from '../store/auth.store';

/**
 * Ties the offline queue to the session, from the root layout (the auth
 * store does not import the queue: that would close an import cycle
 * through the API client).
 *
 * - A new sign-in, or a refreshed token, lets a queue a 401 stopped send again.
 * - Signing out empties it: on a shared guard phone, one person's unsent work
 *   must never go out later under the next person's sign-in.
 *
 * Returns the unsubscribe.
 */
export function bindOfflineQueueToSession(): () => void {
  return useAuthStore.subscribe((state, prev) => {
    if (state.token && state.token !== prev.token) setAuthBlocked(false);
    if (prev.token && !state.token) {
      clearQueue().catch((err: unknown) =>
        console.warn('[offline-queue] could not empty the queue at sign-out', err),
      );
    }
  });
}
