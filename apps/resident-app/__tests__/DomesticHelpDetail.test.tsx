/**
 * One helper: their details, this month's attendance, the last salary
 * noted, and removing them.
 *
 * What would make these fail: a month shown only as coloured dots, which a
 * screen reader skips and colour-blind eyes cannot read; a payment logged
 * through blocking alerts, or an amount like "abc" sent; Remove asking only
 * "Remove this helper?" when it also deletes their whole attendance and
 * payment history; a failed removal that only pops an alert.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: () => mockBack(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({ id: 'h1' }),
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockDelete = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

import DomesticHelpDetailScreen from '../app/domestic-help/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const now = new Date();
const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const HELPER = {
  id: 'h1',
  name: 'Lakshmi Devi',
  role: 'MAID',
  phone: '+919800000002',
  gateAccess: true,
  lastPayment: { amount: 6500, date: `${ym}-01T05:00:00.000Z` },
  attendance: [
    { date: `${ym}-03`, status: 'ABSENT' },
    { date: `${ym}-02`, status: 'PRESENT' },
    { date: `${ym}-01`, status: 'PRESENT' },
  ],
};

function renderDetail() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <DomesticHelpDetailScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue(HELPER);
  mockPost.mockResolvedValue({});
  mockDelete.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('shows who they are and whether the gate lets them in', async () => {
  renderDetail();
  expect(await screen.findByText('Maid')).toBeTruthy();
  expect(screen.getByText('+919800000002')).toBeTruthy();
  expect(screen.getByText('Gate access on')).toBeTruthy();
});

it('the month is counted in words, and each marked day says what it was', async () => {
  renderDetail();
  expect(await screen.findByText('Present: 2')).toBeTruthy();
  expect(screen.getByText('Absent: 1')).toBeTruthy();
  expect(screen.getByLabelText(/^2 \w+, present$/)).toBeTruthy();
  expect(screen.getByLabelText(/^3 \w+, absent$/)).toBeTruthy();
});

it('shows the last payment in rupees', async () => {
  renderDetail();
  expect(await screen.findByText(/₹6,500/)).toBeTruthy();
});

it('notes a payment from a sheet, checking the amount first', async () => {
  renderDetail();
  fireEvent.press(await screen.findByRole('button', { name: 'Note a payment' }));
  const sheet = within(screen.getByTestId('salary-sheet'));
  fireEvent.changeText(sheet.getByLabelText('Amount paid (₹)'), 'abc');
  await act(async () => {
    fireEvent.press(sheet.getByRole('button', { name: 'Save payment' }));
  });
  expect(sheet.getByText(/Enter the amount/)).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();

  fireEvent.changeText(sheet.getByLabelText('Amount paid (₹)'), '7000');
  await act(async () => {
    fireEvent.press(sheet.getByRole('button', { name: 'Save payment' }));
  });
  expect(mockPost).toHaveBeenCalledWith('/domestic-help/h1/salary', { amount: 7000 });
  expect(await screen.findByText(/Payment noted/)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('removing asks first and says their history goes too', async () => {
  renderDetail();
  fireEvent.press(await screen.findByRole('button', { name: 'Remove Lakshmi Devi' }));
  expect(mockDelete).not.toHaveBeenCalled();
  const dialog = within(screen.getByTestId('remove-dialog'));
  expect(dialog.getByText(/attendance and payment records/)).toBeTruthy();
  await act(async () => {
    fireEvent.press(dialog.getByRole('button', { name: 'Remove' }));
  });
  expect(mockDelete).toHaveBeenCalledWith('/domestic-help/h1');
  expect(mockBack).toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed removal says so and stays', async () => {
  mockDelete.mockRejectedValueOnce(new Error('Network Error'));
  renderDetail();
  fireEvent.press(await screen.findByRole('button', { name: 'Remove Lakshmi Devi' }));
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('remove-dialog')).getByRole('button', { name: 'Remove' }),
    );
  });
  expect(await screen.findByText(/was not removed/)).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed load is an error with a retry', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderDetail();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
});
