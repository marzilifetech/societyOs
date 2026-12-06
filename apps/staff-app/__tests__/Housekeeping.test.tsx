/**
 * Staff → Housekeeping jobs and their completion, on the design system.
 *
 * What would make these fail: a finished or cancelled job still listed as
 * work; a job card that does not open its completion step; completing
 * without both photos, or the photos and notes not reaching the server; a
 * failure shown as a modal; light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'j1' }),
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockList = jest.fn();
const mockOne = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  unwrapList: (...args: unknown[]) => mockList(...args),
  getUnwrapped: (...args: unknown[]) => mockOne(...args),
}));
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { patch: (...args: unknown[]) => mockPatch(...args) },
}));
// One photo hook per section; the draft key says which.
const mockPhotos: Record<string, string[]> = {};
jest.mock('../src/hooks/usePhotoAttachments', () => ({
  usePhotoAttachments: ({ draftKey }: { draftKey: string }) => ({
    photos: mockPhotos[draftKey] ?? [],
    takePhoto: jest.fn(),
    removePhoto: jest.fn(),
    uploadAll: jest.fn(async () => [draftKey.endsWith('before') ? 'k-before' : 'k-after']),
    clearDraft: jest.fn(async () => {}),
    isFull: false,
  }),
}));

import HousekeepingCompleteScreen from '../app/housekeeping/[id]/complete';
import HousekeepingJobsScreen from '../app/housekeeping';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.ReactElement) {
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

const job = (id: string, status: string, type = 'DEEP_CLEANING') => ({
  id,
  type,
  status,
  scheduledAt: '2026-12-08T05:30:00.000Z',
  notes: 'Kitchen and balcony',
  resident: { user: { name: 'Asha Rao' }, flat: { block: 'B', number: '204' } },
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  for (const k of Object.keys(mockPhotos)) delete mockPhotos[k];
  mockPatch.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('jobs list', () => {
  it('lists only open jobs, each opening its completion step', async () => {
    mockList.mockResolvedValue([
      job('j1', 'CONFIRMED'),
      job('j2', 'COMPLETED', 'LAUNDRY_FOLDING'),
      job('j3', 'CANCELLED', 'BATHROOM_CLEANING'),
    ]);
    renderScreen(HousekeepingJobsScreen);
    expect(await screen.findByText('Deep cleaning')).toBeTruthy();
    expect(screen.queryByText('Laundry folding')).toBeNull();
    expect(screen.queryByText('Bathroom cleaning')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: /^Deep cleaning for Asha Rao/ }));
    expect(router.push).toHaveBeenCalledWith('/housekeeping/j1/complete');
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    mockList.mockResolvedValue([]);
    renderScreen(HousekeepingJobsScreen);
    expect(await screen.findByText('No housekeeping jobs assigned')).toBeTruthy();
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-housekeeping').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('complete', () => {
  it('waits for both photos, and says which is missing', async () => {
    mockOne.mockResolvedValue(job('j1', 'CONFIRMED'));
    mockPhotos['hk:j1:before'] = ['file:///before.jpg'];
    renderScreen(HousekeepingCompleteScreen);
    expect(await screen.findByText('Take the after photo first.')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Mark complete' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
  });

  it('sends both photos and the notes', async () => {
    mockOne.mockResolvedValue(job('j1', 'CONFIRMED'));
    mockPhotos['hk:j1:before'] = ['file:///before.jpg'];
    mockPhotos['hk:j1:after'] = ['file:///after.jpg'];
    renderScreen(HousekeepingCompleteScreen);
    await screen.findByText('Kitchen and balcony');
    fireEvent.changeText(screen.getByLabelText('Notes (optional)'), 'Left keys with guard');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Mark complete' }));
    });
    expect(mockPatch).toHaveBeenCalledWith('/housekeeping/j1/status', {
      status: 'COMPLETED',
      beforePhotoUrl: 'k-before',
      afterPhotoUrl: 'k-after',
      notes: 'Left keys with guard',
    });
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows a failure beside the button', async () => {
    mockOne.mockResolvedValue(job('j1', 'CONFIRMED'));
    mockPhotos['hk:j1:before'] = ['file:///before.jpg'];
    mockPhotos['hk:j1:after'] = ['file:///after.jpg'];
    mockPatch.mockRejectedValueOnce(new Error('Job was cancelled'));
    renderScreen(HousekeepingCompleteScreen);
    await screen.findByText('Kitchen and balcony');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Mark complete' }));
    });
    expect(screen.getByText('Job was cancelled')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});
