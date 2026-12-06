/**
 * Staff → Start work / Complete work / Dispute response, on the design system.
 *
 * What would make these fail: work started or completed without its proof
 * photo; the proof or the response not reaching the server; a failure shown
 * as a modal to dismiss (or not at all) instead of beside the button; the
 * guard not told why the button is not ready; light-only colours at night.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 't1' }),
  Stack: { Screen: () => null },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockTask: { current: Record<string, unknown> } = { current: {} };
jest.mock('../src/hooks/useTask', () => ({
  useTask: () => ({
    data: mockTask.current,
    isError: false,
    error: null,
    refetch: jest.fn(),
    isRefetching: false,
  }),
  useRefreshTask: () => jest.fn(),
}));
const mockPhotos: { current: string[] } = { current: [] };
const mockUploadAll = jest.fn();
jest.mock('../src/hooks/usePhotoAttachments', () => ({
  usePhotoAttachments: () => ({
    photos: mockPhotos.current,
    takePhoto: jest.fn(),
    removePhoto: jest.fn(),
    uploadAll: (...args: unknown[]) => mockUploadAll(...args),
    clearDraft: jest.fn(async () => {}),
    isFull: false,
  }),
}));
const mockPost = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

import CompleteWorkScreen from '../app/tasks/[id]/complete';
import DisputeResponseScreen from '../app/tasks/[id]/dispute';
import StartWorkScreen from '../app/tasks/[id]/start';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderScreen = (Screen: () => React.ReactElement) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ToastHost>
          <Screen />
        </ToastHost>
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );

const task = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 't1',
  category: 'Plumbing',
  description: 'Kitchen tap is leaking',
  status,
  resident: {
    user: { name: 'Asha Rao', phone: '+919800000001' },
    flat: { block: 'B', number: '204' },
  },
  photos: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  ...extra,
});

const press = async (name: string) => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });
};

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockPhotos.current = [];
  mockUploadAll.mockResolvedValue(['k1']);
  mockPost.mockResolvedValue({});
  mockPatch.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('Start work', () => {
  it('waits for a before photo, and says so', () => {
    mockTask.current = task('ASSIGNED');
    renderScreen(StartWorkScreen);
    expect(
      screen.getByRole('button', { name: 'Start work' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByText('Take a before photo first.')).toBeTruthy();
  });

  it('saves the proof, starts the task and goes back', async () => {
    mockTask.current = task('ASSIGNED');
    mockPhotos.current = ['file:///before.jpg'];
    renderScreen(StartWorkScreen);
    await press('Start work');
    expect(mockPost).toHaveBeenCalledWith('/service-requests/t1/proof', { photoUrl: 'k1' });
    expect(mockPatch).toHaveBeenCalledWith('/service-requests/t1/status', {
      status: 'IN_PROGRESS',
    });
    expect(screen.getByText(/Work started/)).toBeTruthy();
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('shows a failure beside the button', async () => {
    mockTask.current = task('ASSIGNED');
    mockPhotos.current = ['file:///before.jpg'];
    mockPatch.mockRejectedValueOnce(new Error('Network Error'));
    renderScreen(StartWorkScreen);
    await press('Start work');
    expect(screen.getByText('Couldn’t start')).toBeTruthy();
    expect(screen.getByText('Network Error')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

describe('Complete work', () => {
  it('sends the after photos and notes, then confirms', async () => {
    mockTask.current = task('IN_PROGRESS');
    mockPhotos.current = ['file:///after.jpg'];
    renderScreen(CompleteWorkScreen);
    fireEvent.changeText(screen.getByLabelText('Work notes (optional)'), ' Replaced washer ');
    await press('Mark complete');
    expect(mockPatch).toHaveBeenCalledWith('/service-requests/t1/complete', {
      photoUrls: ['k1'],
      notes: 'Replaced washer',
    });
    expect(screen.getByText('Work completed')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Back to tasks' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('cannot complete a task that has not started', () => {
    mockTask.current = task('ASSIGNED');
    mockPhotos.current = ['file:///after.jpg'];
    renderScreen(CompleteWorkScreen);
    expect(
      screen.getByRole('button', { name: 'Mark complete' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    expect(screen.getByText('Start the task before completing it.')).toBeTruthy();
  });
});

describe('Dispute response', () => {
  it('shows the dispute and sends the response to the admin', async () => {
    mockTask.current = task('IN_PROGRESS', { disputeReason: 'Tap still drips at night' });
    renderScreen(DisputeResponseScreen);
    expect(screen.getByText('Tap still drips at night')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Send to admin' }).props.accessibilityState,
    ).toMatchObject({ disabled: true });
    fireEvent.changeText(screen.getByLabelText('Your response'), 'Washer replaced again');
    await press('Send to admin');
    expect(mockPost).toHaveBeenCalledWith('/service-requests/t1/dispute-response', {
      response: 'Washer replaced again',
      photoUrls: ['k1'],
    });
    expect(screen.getByText(/sent to the admin/)).toBeTruthy();
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('draws from the dark palette at night', () => {
    mockScheme.colorScheme = 'dark';
    mockTask.current = task('IN_PROGRESS', { disputeReason: 'Tap still drips' });
    renderScreen(DisputeResponseScreen);
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-task-dispute').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});
