/**
 * The offline queue follows the session. On a shared guard phone, one
 * person's unsent work must never go out later under the next person's
 * sign-in; and a queue a 401 stopped must send again once someone signs in.
 *
 * What would make these fail: sign-out leaving the queue in place; a new
 * sign-in or a refreshed token leaving a 401-stopped queue stuck; the queue
 * cleared on a mere token refresh.
 */
jest.mock('../src/lib/api', () => ({
  setApiTokens: jest.fn(),
  api: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), delete: jest.fn() },
  clientForSession: jest.fn(),
}));
jest.mock('../src/lib/offline-queue', () => ({
  clearQueue: jest.fn().mockResolvedValue(undefined),
  setAuthBlocked: jest.fn(),
}));

import { clearQueue, setAuthBlocked } from '../src/lib/offline-queue';
import { bindOfflineQueueToSession } from '../src/lib/queue-session';
import { useAuthStore } from '../src/store/auth.store';

let unbind: () => void;
beforeEach(() => {
  useAuthStore.setState({ token: null, refreshToken: null });
  jest.clearAllMocks();
  unbind = bindOfflineQueueToSession();
});
afterEach(() => unbind());

it('signing out empties the queue', () => {
  useAuthStore.setState({ token: 'guard-a' });
  useAuthStore.setState({ token: null });
  expect(clearQueue).toHaveBeenCalledTimes(1);
});

it('a sign-in, or a refreshed token, lets a stopped queue send again', () => {
  useAuthStore.setState({ token: 'guard-a' });
  expect(setAuthBlocked).toHaveBeenLastCalledWith(false);
  jest.mocked(setAuthBlocked).mockClear();
  useAuthStore.setState({ token: 'guard-a-refreshed' });
  expect(setAuthBlocked).toHaveBeenLastCalledWith(false);
  expect(clearQueue).not.toHaveBeenCalled();
});

it('stops following the session once unbound', () => {
  unbind();
  useAuthStore.setState({ token: 'guard-a' });
  useAuthStore.setState({ token: null });
  expect(clearQueue).not.toHaveBeenCalled();
  unbind = () => undefined;
});
