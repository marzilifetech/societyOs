/**
 * Maintenance (Home → Maintenance): what is owed, every bill, and one bill.
 * Bills are paid at the society office; the app has no payment gateway.
 *
 * What would make these fail: the total owed counting a paid bill, or not
 * being the server's own amounts; a Pay button appearing (there is nowhere to
 * pay); the office instruction going missing; an overdue bill not saying so
 * in words; a bill row announced without its amount and status; Export no
 * longer fetching the CSV with the token (the old browser link was a 401); a
 * receipt fetched from anywhere but the bill's payment; a failed load shown
 * as an empty list instead of an error with a retry.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { ComponentType } from 'react';
import { Linking, Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'b1' }),
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
const mockGetText = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args) },
  getText: (...args: unknown[]) => mockGetText(...args),
}));

import MaintenanceScreen from '../app/maintenance';
import BillsListScreen from '../app/maintenance/bills';
import BillDetailScreen from '../app/maintenance/bills/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: ComponentType) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <Screen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const bill = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  month: '2026-11',
  amount: 2500,
  status,
  dueDate: '2026-11-10T00:00:00.000Z',
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Maintenance', () => {
  it('shows what is owed as the server sent it, and where to pay', async () => {
    mockGet.mockResolvedValue([
      bill('a', 'PENDING', { month: '2026-12', amount: 2500, dueDate: '2026-12-10T00:00:00.000Z' }),
      bill('b', 'OVERDUE', { amount: 1200 }),
      bill('c', 'SUCCESS', { month: '2026-10', amount: 9999 }),
    ]);
    renderScreen(MaintenanceScreen);

    expect(await screen.findByText('₹3,700')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/maintenance/bills');
    // The bill due first, not the latest raised.
    expect(screen.getByText('Due 10 November')).toBeTruthy();
    expect(screen.getByText(/Late fees may apply/)).toBeTruthy();
    expect(screen.getByText('Please pay at the society office.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Pay/ })).toBeNull();
  });

  it('nothing owed says so, and recent payments open their bill', async () => {
    mockGet.mockResolvedValue([bill('p1', 'SUCCESS')]);
    renderScreen(MaintenanceScreen);

    expect(await screen.findByText('No dues right now')).toBeTruthy();
    expect(screen.getByText(/You are all paid up/)).toBeTruthy();
    fireEvent.press(
      screen.getByRole('button', { name: 'November 2026, ₹2,500, Paid. Opens the bill.' }),
    );
    expect(router.push).toHaveBeenCalledWith('/maintenance/bills/p1');

    fireEvent.press(screen.getByRole('button', { name: 'See all bills' }));
    expect(router.push).toHaveBeenCalledWith('/maintenance/bills');
  });

  it('a failed load is an error with a retry, not an empty account', async () => {
    mockGet.mockRejectedValueOnce(new Error('down'));
    renderScreen(MaintenanceScreen);

    expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
    expect(screen.queryByText('No dues right now')).toBeNull();
    mockGet.mockResolvedValue([]);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No dues right now')).toBeTruthy();
  });
});

describe('All bills', () => {
  it('lists every bill, newest first, each announced with its amount and status', async () => {
    mockGet.mockResolvedValue([
      bill('old', 'SUCCESS', { month: '2026-09' }),
      bill('new', 'OVERDUE', { month: '2026-11', amount: 1200.5 }),
    ]);
    renderScreen(BillsListScreen);

    const rows = await screen.findAllByRole('button', { name: /Opens the bill/ });
    expect(rows.map((r) => r.props.accessibilityLabel)).toEqual([
      'November 2026, ₹1,200.50, Overdue. Opens the bill.',
      'September 2026, ₹2,500, Paid. Opens the bill.',
    ]);
    fireEvent.press(rows[0]);
    expect(router.push).toHaveBeenCalledWith('/maintenance/bills/new');
  });

  it('exports the bills with the signed-in request, to the share sheet', async () => {
    mockGet.mockResolvedValue([bill('a', 'SUCCESS')]);
    mockGetText.mockResolvedValue('month,amount\n2026-11,2500');
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    renderScreen(BillsListScreen);

    fireEvent.press(await screen.findByRole('button', { name: 'Export bills' }));
    await screen.findByRole('button', { name: 'Export bills' });
    expect(mockGetText).toHaveBeenCalledWith('/maintenance/bills/export?format=csv');
    expect(share).toHaveBeenCalledWith({
      title: 'Maintenance bills',
      message: 'month,amount\n2026-11,2500',
    });
  });

  it('no bills says so', async () => {
    mockGet.mockResolvedValue([]);
    renderScreen(BillsListScreen);
    expect(await screen.findByText('No bills yet')).toBeTruthy();
  });
});

describe('A bill', () => {
  it('an unpaid bill shows its breakdown, total and where to pay it', async () => {
    mockGet.mockResolvedValue(
      bill('b1', 'OVERDUE', { breakdown: { base: 2500, rateMode: 'FLAT' }, payments: [] }),
    );
    renderScreen(BillDetailScreen);

    expect(await screen.findByText('November 2026')).toBeTruthy();
    expect(mockGet).toHaveBeenCalledWith('/maintenance/bills/b1');
    expect(screen.getByText(/overdue$/)).toBeTruthy();
    expect(screen.getByText('Maintenance charge')).toBeTruthy();
    expect(screen.getByText('Overdue')).toBeTruthy();
    expect(screen.getByText('Please pay ₹2,500 at the society office.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Download receipt' })).toBeNull();
  });

  it('a paid bill opens the receipt of the payment that went through', async () => {
    mockGet.mockImplementation((path: string) =>
      Promise.resolve(
        path === '/maintenance/receipt/pay1'
          ? { url: 'https://example.test/r.pdf' }
          : bill('b1', 'SUCCESS', {
              // The server lists payments in no fixed order; a failed
              // attempt first used to open the wrong receipt.
              payments: [
                {
                  id: 'fail1',
                  amount: 2500,
                  paidAt: '2026-11-09T05:00:00.000Z',
                  status: 'FAILED',
                },
                {
                  id: 'pay1',
                  amount: 2500,
                  paidAt: '2026-11-08T05:00:00.000Z',
                  status: 'SUCCESS',
                },
              ],
            }),
      ),
    );
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderScreen(BillDetailScreen);

    fireEvent.press(await screen.findByRole('button', { name: 'Download receipt' }));
    await screen.findByText('Payments');
    expect(mockGet).toHaveBeenCalledWith('/maintenance/receipt/pay1');
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://example.test/r.pdf'));
    expect(screen.queryByText(/at the society office/)).toBeNull();
  });

  it('a failed load is an error with a retry', async () => {
    mockGet.mockRejectedValueOnce(new Error('down'));
    renderScreen(BillDetailScreen);
    expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
  });
});
