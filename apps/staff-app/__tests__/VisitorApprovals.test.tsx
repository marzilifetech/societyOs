/**
 * Staff → Visitor approvals, on the design system.
 *
 * What would make these fail: Reject acting on the first tap; Approve or
 * Reject not reaching the server, or failing in silence; the resident read
 * from only one of the two shapes the API sends (it rendered "Visiting
 * resident · Flat —"); no word on what happened after a decision; light-only
 * colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { patch: (...args: unknown[]) => mockPatch(...args) },
}));
const mockList = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (...args: unknown[]) => mockList(...args),
}));

import VisitorApprovalsScreen from '../app/visitors';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderVisitors() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <VisitorApprovalsScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const RAVI = {
  id: 'v1',
  name: 'Ravi Verma',
  purpose: 'Delivery',
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
};
const MEERA = {
  id: 'v2',
  name: 'Meera Iyer',
  resident: { name: 'Kiran Shah', unit: { tower: 'B', flatNumber: '202' } },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockList.mockResolvedValue([RAVI, MEERA]);
  mockPatch.mockResolvedValue({});
});

it('reads the resident from either shape the API sends', async () => {
  renderVisitors();
  expect(await screen.findByText('Visiting Asha Rao · Flat A-101')).toBeTruthy();
  expect(screen.getByText('Visiting Kiran Shah · Flat B-202')).toBeTruthy();
});

it('approves, and says who is allowed in', async () => {
  renderVisitors();
  await screen.findByText('Ravi Verma');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Approve Ravi Verma' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/staff/visitors/v1/approve', {});
  expect(await screen.findByText('Ravi Verma is allowed in')).toBeTruthy();
});

it('asks before rejecting', async () => {
  renderVisitors();
  await screen.findByText('Meera Iyer');
  fireEvent.press(screen.getByRole('button', { name: 'Reject Meera Iyer' }));
  expect(mockPatch).not.toHaveBeenCalled();
  expect(screen.getByText('Meera Iyer will not be allowed in.')).toBeTruthy();
  await act(async () => {
    fireEvent.press(
      within(screen.getByTestId('reject-dialog')).getByRole('button', { name: 'Reject' }),
    );
  });
  expect(mockPatch).toHaveBeenCalledWith('/staff/visitors/v2/reject', {});
});

it('says when a decision did not go through', async () => {
  mockPatch.mockRejectedValue(new Error('Network Error'));
  renderVisitors();
  await screen.findByText('Ravi Verma');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Approve Ravi Verma' }));
  });
  await waitFor(() => expect(screen.getByText(/Could not approve Ravi Verma/)).toBeTruthy());
});

it('says when nobody is waiting', async () => {
  mockList.mockResolvedValue([]);
  renderVisitors();
  expect(await screen.findByText('No pending approvals')).toBeTruthy();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  renderVisitors();
  await screen.findByText('Ravi Verma');
  const bg = StyleSheet.flatten(screen.getByTestId('staff-visitors').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
