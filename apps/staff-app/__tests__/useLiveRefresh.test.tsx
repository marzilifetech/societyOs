/**
 * useLiveRefresh — an open screen refetches when the server says something
 * changed, instead of polling every few seconds.
 *
 * What would make these fail: the hook not subscribing to the event, not
 * refetching the query it was given when the event arrives, subscribing
 * while disabled (signed out), or leaving the listener behind on unmount.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

const mockUnsubscribe = jest.fn();
const listeners = new Map<string, (data: unknown) => void>();
const mockSubscribe = jest.fn((event: string, listener: (data: unknown) => void) => {
  listeners.set(event, listener);
  return mockUnsubscribe;
});
jest.mock('../src/lib/socket', () => ({
  subscribe: (event: string, listener: (data: unknown) => void) => mockSubscribe(event, listener),
}));

import { useLiveRefresh } from '../src/hooks/useLiveRefresh';

function setup(enabled?: boolean) {
  const qc = new QueryClient();
  const invalidate = jest.spyOn(qc, 'invalidateQueries').mockResolvedValue();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useLiveRefresh('sos:new', ['sos', 'active'], enabled), {
    wrapper,
  });
  return { invalidate, ...hook };
}

beforeEach(() => {
  jest.clearAllMocks();
  listeners.clear();
});

it('refetches the query when the event arrives', () => {
  const { invalidate } = setup();

  expect(mockSubscribe).toHaveBeenCalledWith('sos:new', expect.any(Function));
  expect(invalidate).not.toHaveBeenCalled();

  listeners.get('sos:new')?.({ id: 'a1' });

  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['sos', 'active'] });
});

it('stops listening when the screen closes', () => {
  const { unmount } = setup();
  unmount();
  expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
});

it('does not listen while disabled', () => {
  setup(false);
  expect(mockSubscribe).not.toHaveBeenCalled();
});
