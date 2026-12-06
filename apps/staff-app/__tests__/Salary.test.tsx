/**
 * Staff → Salary slips, on the design system. Display only: the screen reads
 * GET /staff/salary and shows it; nothing here moves money.
 *
 * What would make these fail: a slip a screen reader hears as loose numbers
 * instead of "March 2026, take-home …"; amounts an older API sent as strings
 * concatenated into the total instead of added; a "View" button on a slip
 * with no file; a payslip viewer with no labelled way out; a year switch
 * that does not refetch; an empty year that does not say which year; a
 * failed load with no retry; light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));
jest.mock('react-native-webview', () => () => null);
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));
const mockList = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (...args: unknown[]) => mockList(...args),
}));

import SalaryScreen from '../app/salary';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderSalary() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <SalaryScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const YEAR = new Date().getFullYear();
const SLIPS = [
  {
    id: 's1',
    period: `${YEAR}-03`,
    grossPay: 25000,
    deductions: 3500,
    netPay: 21500,
    fileUrl: 'https://cdn/mar.pdf',
  },
  // An older API build sent these Decimal amounts as strings.
  { id: 's2', period: `${YEAR}-02`, grossPay: '24000', deductions: '3000', netPay: '21000' },
];

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockList.mockResolvedValue(SLIPS);
});

it('reads each slip in words, take-home first, and adds string amounts as numbers', async () => {
  renderSalary();
  expect(
    await screen.findByLabelText(
      `March ${YEAR}. Take-home ₹21,500. Gross ₹25,000, deductions ₹3,500.`,
    ),
  ).toBeTruthy();
  expect(
    screen.getByLabelText(`February ${YEAR}. Take-home ₹21,000. Gross ₹24,000, deductions ₹3,000.`),
  ).toBeTruthy();
  expect(screen.getByLabelText(`Total take-home in ${YEAR}: ₹42,500`)).toBeTruthy();
  expect(mockList).toHaveBeenCalledWith(`/staff/salary?year=${YEAR}`);
});

it('offers the payslip only where there is one, and the viewer has a way out', async () => {
  renderSalary();
  await screen.findByTestId('slip-s1');
  expect(
    within(screen.getByTestId('slip-s2')).queryByRole('button', { name: /payslip/ }),
  ).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: `View the March ${YEAR} payslip` }));
  const viewer = screen.getByTestId('payslip-viewer');
  fireEvent.press(within(viewer).getByRole('button', { name: 'Close payslip' }));
  expect(screen.queryByTestId('payslip-viewer')).toBeNull();
});

it('switching the year loads that year, and an empty year says which', async () => {
  renderSalary();
  await screen.findByTestId('slip-s1');
  mockList.mockResolvedValue([]);
  fireEvent.press(screen.getByRole('tab', { name: String(YEAR - 1) }));
  await waitFor(() => expect(mockList).toHaveBeenCalledWith(`/staff/salary?year=${YEAR - 1}`));
  expect(await screen.findByText(`No salary slips for ${YEAR - 1}`)).toBeTruthy();
});

it('offers a retry when the slips could not be loaded', async () => {
  mockList.mockRejectedValue(new Error('Network Error'));
  renderSalary();
  expect(await screen.findByText('Network Error')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Try again/ })).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  renderSalary();
  await screen.findByTestId('slip-s1');
  const bg = StyleSheet.flatten(screen.getByTestId('staff-salary').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
