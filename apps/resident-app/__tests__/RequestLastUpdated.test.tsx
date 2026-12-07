/**
 * The complaint, service and help-request trackers say when the request last
 * changed, so a resident can tell "nothing has happened" from "something
 * happened that I missed" without phoning the office.
 *
 * What would make these fail: a tracker without the row; the row shown on a
 * request nobody has touched (it would only repeat "Raised on").
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { formatWhen } from '@marzi/ui-core';
import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'r-1' }),
  useSegments: () => [],
  useFocusEffect: () => {},
}));
jest.mock('../src/hooks/useRefreshOnFocus', () => ({ useRefreshOnFocus: () => {} }));
const mockGet = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { get: (...args: unknown[]) => mockGet(...args), post: jest.fn(), patch: jest.fn() },
}));

import ComplaintDetailScreen from '../app/complaints/[id]';
import HelpRequestDetailScreen from '../app/help-requests/[id]';
import ServiceDetailScreen from '../app/services/[id]';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: ComponentType) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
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

const RAISED = '2026-12-01T05:00:00.000Z';
const CHANGED = '2026-12-03T10:20:00.000Z';

const SCREENS: [string, ComponentType, Record<string, unknown>][] = [
  [
    'complaint',
    ComplaintDetailScreen,
    { id: 'r-1', category: 'NOISE', title: 'Noise', status: 'UNDER_REVIEW' },
  ],
  [
    'service request',
    ServiceDetailScreen,
    { id: 'r-1', category: 'Plumber', status: 'SCHEDULED', description: 'Tap drips' },
  ],
  [
    'help request',
    HelpRequestDetailScreen,
    { id: 'r-1', category: 'COURIER', status: 'IN_PROGRESS', description: 'Two boxes' },
  ],
];

beforeEach(() => jest.clearAllMocks());

describe.each(SCREENS)('the %s tracker', (_name, Screen, row) => {
  it('says when it last changed', async () => {
    mockGet.mockResolvedValue({ ...row, createdAt: RAISED, updatedAt: CHANGED });
    renderScreen(Screen);
    expect(await screen.findByText('Last updated')).toBeTruthy();
    expect(screen.getByText(formatWhen(new Date(CHANGED)))).toBeTruthy();
  });

  it('has no such row when nothing has changed since it was raised', async () => {
    mockGet.mockResolvedValue({ ...row, createdAt: RAISED, updatedAt: RAISED });
    renderScreen(Screen);
    expect(await screen.findByText('Status')).toBeTruthy();
    expect(screen.queryByText('Last updated')).toBeNull();
  });
});
