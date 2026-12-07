/**
 * Staff → Add Entry → waiting for the resident's answer, on the design system.
 *
 * What would make these fail: an answer not shown in words (colour alone);
 * the guard left with a spinner and no way out when the check fails; no
 * call-the-resident fallback once they have waited a while; the next-step
 * buttons going to the wrong place; light-only colours at night; the answer
 * waiting for the next poll when the server has already announced it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'v1' }),
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
}));
const mockLive = new Map<string, (data: unknown) => void>();
jest.mock('../src/lib/socket', () => ({
  subscribe: (event: string, listener: (data: unknown) => void) => {
    mockLive.set(event, listener);
    return () => mockLive.delete(event);
  },
}));

import AwaitingDecisionScreen from '../app/entry/awaiting/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderAwaiting() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <AwaitingDecisionScreen />
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const visitor = (approvalStatus: string, extra: Record<string, unknown> = {}) => ({
  id: 'v1',
  name: 'Ravi Kumar',
  photoUrl: null,
  type: 'GUEST',
  deliveryPartner: null,
  approvalStatus,
  resident: {
    user: { name: 'Asha Rao', phone: '+919800000001' },
    flat: { block: 'B', number: '204' },
  },
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockScheme.colorScheme = 'light';
});

it('says the answer in words, with the next step', async () => {
  mockGet.mockResolvedValue(visitor('APPROVED'));
  renderAwaiting();
  expect(await screen.findByText('Approved')).toBeTruthy();
  expect(screen.getByText('Let them in.')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Add another entry' }));
  expect(router.replace).toHaveBeenCalledWith('/entry/new');
  fireEvent.press(screen.getByRole('button', { name: 'Back to home' }));
  expect(router.replace).toHaveBeenCalledWith('/(tabs)');
});

it('names a delivery’s partner and a leave-at-security answer', async () => {
  mockGet.mockResolvedValue(
    visitor('LEFT_AT_SECURITY', { type: 'DELIVERY', deliveryPartner: 'Swiggy' }),
  );
  renderAwaiting();
  expect(await screen.findByText('Leave at security')).toBeTruthy();
  expect(screen.getByText('Swiggy')).toBeTruthy();
});

it('offers a way out when the check fails', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderAwaiting();
  const retry = await screen.findByRole('button', { name: /Try again/ });
  mockGet.mockResolvedValue(visitor('REJECTED'));
  await act(async () => {
    fireEvent.press(retry);
  });
  expect(await screen.findByText('Rejected')).toBeTruthy();
});

it('lets the guard leave while waiting', async () => {
  mockGet.mockResolvedValue(visitor('PENDING'));
  renderAwaiting();
  expect(await screen.findByText('Waiting for resident…')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(router.replace).toHaveBeenCalledWith('/(tabs)');
});

it('offers to call the resident after a long wait', async () => {
  jest.useFakeTimers();
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  mockGet.mockResolvedValue(visitor('PENDING'));
  renderAwaiting();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText('Waiting for resident…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Call Asha Rao/ })).toBeNull();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(2 * 60_000 + 10);
  });
  fireEvent.press(screen.getByRole('button', { name: 'Call Asha Rao (B-204)' }));
  expect(open).toHaveBeenCalledWith('tel:+919800000001');
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  mockGet.mockResolvedValue(visitor('PENDING'));
  renderAwaiting();
  await screen.findByText('Waiting for resident…');
  const bg = StyleSheet.flatten(
    screen.getByTestId('staff-entry-awaiting').props.style,
  ).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});

it('shows the answer the moment the server announces it, not on the next check', async () => {
  jest.useFakeTimers();
  mockGet.mockResolvedValueOnce(visitor('PENDING')).mockResolvedValue(visitor('REJECTED'));
  renderAwaiting();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(screen.getByText('Waiting for resident…')).toBeTruthy();

  await act(async () => {
    mockLive.get('visitor:decided')?.({ visitorId: 'v1', approvalStatus: 'REJECTED' });
    await jest.advanceTimersByTimeAsync(0);
  });

  expect(screen.getByText('Rejected')).toBeTruthy();
  // One load and one refetch on the event: no poll had come round yet.
  expect(mockGet).toHaveBeenCalledTimes(2);
});
