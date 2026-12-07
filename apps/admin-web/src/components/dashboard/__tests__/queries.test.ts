import { beforeEach, expect, it, vi } from 'vitest';

/**
 * The dashboard's SOS card shows a new alert the moment it is raised, as the
 * SOS page does, instead of on a 30-second poll.
 *
 * What would make this fail: the card not listening for `sos:new`, listening
 * on a key other than the one it reads (so the event refetches nothing), or
 * polling faster than the page's fallback again.
 */
const { useQuery, useLiveRefresh } = vi.hoisted(() => ({
  useQuery: vi.fn((options: unknown) => options),
  useLiveRefresh: vi.fn(),
}));
vi.mock('@tanstack/react-query', () => ({ useQuery }));
vi.mock('@/lib/live', () => ({ useLiveRefresh }));
vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));
vi.mock('@/store/auth.store', () => ({ useAuthStore: vi.fn() }));

import { useActiveSos } from '@/components/dashboard/queries';
import { SOS_FALLBACK_POLL_SECONDS } from '@/lib/sos';

beforeEach(() => vi.clearAllMocks());

it('refetches the SOS card on sos:new, with the SOS page’s slow poll as the fallback', () => {
  useActiveSos();

  const options = useQuery.mock.calls[0][0] as { queryKey: unknown; refetchInterval: number };
  expect(options.queryKey).toEqual(['active-sos']);
  expect(useLiveRefresh).toHaveBeenCalledWith('sos:new', options.queryKey);
  expect(options.refetchInterval).toBe(SOS_FALLBACK_POLL_SECONDS * 1000);
});
