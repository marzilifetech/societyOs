/**
 * When react-query thinks the phone is offline, every request pauses: nothing
 * loads, nothing fails, and screens sit on their empty or loading state.
 *
 * Android's "internet reachable" probe asks Google, so it reads false on
 * networks that block that probe while our API works, and on a phone whose
 * DNS is stale. The staff app trusted it and paused every request; the
 * resident app stopped trusting it already. Only a missing connection counts.
 *
 * What would make this fail: `isInternetReachable === false` pausing
 * requests again, or a real loss of connection no longer pausing them.
 */
import { onlineManager } from '@tanstack/react-query';

type NetState = { isConnected: boolean | null; isInternetReachable: boolean | null };
let mockNetListener: ((s: NetState) => void) | undefined;
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (fn: (s: NetState) => void) => {
      mockNetListener = fn;
      return () => undefined;
    },
  },
}));
jest.mock('../src/lib/app-version', () => ({ APP_VERSION_LABEL: 'test' }));

import { startQueryLifecycle } from '../src/lib/query-client';

let stop: () => void;
beforeAll(() => {
  stop = startQueryLifecycle();
});
afterAll(() => {
  stop();
  onlineManager.setOnline(true);
});

const report = (s: NetState) => {
  expect(mockNetListener).toBeDefined();
  mockNetListener!(s);
};

describe('what counts as online', () => {
  it('a connection whose reachability probe failed is still online', () => {
    report({ isConnected: true, isInternetReachable: false });
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('a connection whose probe has not answered yet is online', () => {
    report({ isConnected: true, isInternetReachable: null });
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('no connection at all is offline', () => {
    report({ isConnected: false, isInternetReachable: false });
    expect(onlineManager.isOnline()).toBe(false);
  });
});
