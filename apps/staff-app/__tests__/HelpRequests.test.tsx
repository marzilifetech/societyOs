/**
 * Staff → Help requests (list, detail, complete), on the design system.
 *
 * What would make these fail: a request filed under the wrong group, or its
 * state carried by colour alone; the next step for the request's state
 * missing or calling the wrong endpoint; a request handed back on one tap;
 * a failure shown as a modal (or not at all); completing without the proof
 * photo; light-only colours at night.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'h1' }),
  Stack: { Screen: () => null },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockList = jest.fn();
const mockOne = jest.fn();
jest.mock('../src/lib/unwrapped-get', () => ({
  getUnwrappedArray: (...args: unknown[]) => mockList(...args),
  getUnwrapped: (...args: unknown[]) => mockOne(...args),
}));
const mockPost = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));
const mockPhotos: { current: string[] } = { current: [] };
jest.mock('../src/hooks/usePhotoAttachments', () => ({
  usePhotoAttachments: () => ({
    photos: mockPhotos.current,
    takePhoto: jest.fn(),
    removePhoto: jest.fn(),
    uploadAll: jest.fn(async () => ['k1']),
    clearDraft: jest.fn(async () => {}),
    isFull: false,
  }),
}));

import HelpRequestDetailScreen from '../app/help-requests/[id]';
import HelpRequestCompleteScreen from '../app/help-requests/[id]/complete';
import HelpRequestsScreen from '../app/help-requests';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen(Screen: () => React.ReactElement) {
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

const request = (id: string, status: string, assignedStaffId: string | null, type = 'TAXI') => ({
  id,
  type,
  status,
  assignedStaffId,
  description: 'Cab to the hospital at 10',
  createdAt: '2026-12-07T04:30:00.000Z',
  resident: {
    user: { name: 'Asha Rao', phone: '+919800000001' },
    flat: { block: 'B', number: '204' },
  },
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockPhotos.current = [];
  mockPost.mockResolvedValue({});
  mockPatch.mockResolvedValue({});
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

describe('list', () => {
  it('groups requests, with each state in words', async () => {
    mockList.mockResolvedValue([
      request('h1', 'PENDING', null),
      request('h2', 'IN_PROGRESS', 'me', 'PHARMACY'),
      request('h3', 'COMPLETED', 'me', 'COURIER'),
    ]);
    renderScreen(HelpRequestsScreen);
    expect(await screen.findByText('Waiting for someone (1)')).toBeTruthy();
    expect(screen.getByText('Yours (1)')).toBeTruthy();
    expect(screen.getByText('Done (1)')).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.getByText('In progress')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: /^Taxi \/ cab for Asha Rao/ }));
    expect(router.push).toHaveBeenCalledWith('/help-requests/h1');
  });

  it('says when there is nothing to do', async () => {
    mockList.mockResolvedValue([]);
    renderScreen(HelpRequestsScreen);
    expect(await screen.findByText('No help requests right now')).toBeTruthy();
  });

  it('draws from the dark palette at night', async () => {
    mockScheme.colorScheme = 'dark';
    mockList.mockResolvedValue([]);
    renderScreen(HelpRequestsScreen);
    await screen.findByText('No help requests right now');
    const bg = StyleSheet.flatten(
      screen.getByTestId('staff-help-requests').props.style,
    ).backgroundColor;
    expect(bg).toBe(palettes.dark.background);
  });
});

describe('detail', () => {
  it('takes an open request', async () => {
    mockOne.mockResolvedValue(request('h1', 'PENDING', null));
    renderScreen(HelpRequestDetailScreen);
    await screen.findByText('Cab to the hospital at 10');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'I’ll do it' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/staff/help-requests/h1/accept', {});
  });

  it('starts an accepted request and offers a call', async () => {
    mockOne.mockResolvedValue(request('h1', 'ACCEPTED', 'me'));
    renderScreen(HelpRequestDetailScreen);
    await screen.findByText('Cab to the hospital at 10');
    expect(screen.getByRole('button', { name: 'Call Asha Rao' })).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Start now' }));
    });
    expect(mockPatch).toHaveBeenCalledWith('/staff/help-requests/h1/status', {
      status: 'IN_PROGRESS',
    });
  });

  it('asks before handing a request back', async () => {
    mockOne.mockResolvedValue(request('h1', 'IN_PROGRESS', 'me'));
    renderScreen(HelpRequestDetailScreen);
    await screen.findByText('Cab to the hospital at 10');
    fireEvent.press(screen.getByRole('button', { name: 'Give it back' }));
    expect(mockPost).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(
        within(screen.getByTestId('decline-dialog')).getByRole('button', { name: 'Give it back' }),
      );
    });
    expect(mockPost).toHaveBeenCalledWith('/staff/help-requests/h1/decline', {});
    expect(router.back).toHaveBeenCalled();
  });

  it('shows a failure as a toast, not a pop-up', async () => {
    mockOne.mockResolvedValue(request('h1', 'PENDING', null));
    mockPost.mockRejectedValueOnce(new Error('Someone else took it'));
    renderScreen(HelpRequestDetailScreen);
    await screen.findByText('Cab to the hospital at 10');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'I’ll do it' }));
    });
    expect(await screen.findByText(/Someone else took it/)).toBeTruthy();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

describe('complete', () => {
  it('needs the proof photo, then tells the resident', async () => {
    mockOne.mockResolvedValue(request('h1', 'IN_PROGRESS', 'me'));
    const view = renderScreen(HelpRequestCompleteScreen);
    await screen.findByText('Cab to the hospital at 10');
    expect(screen.getByText('Take a photo showing the job is done.')).toBeTruthy();
    view.unmount();

    mockPhotos.current = ['file:///done.jpg'];
    renderScreen(HelpRequestCompleteScreen);
    await screen.findByText('Cab to the hospital at 10');
    fireEvent.changeText(screen.getByLabelText('Notes (optional)'), 'Dropped at the clinic');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Mark complete' }));
    });
    expect(mockPost).toHaveBeenCalledWith('/staff/help-requests/h1/complete', {
      photoUrl: 'k1',
      notes: 'Dropped at the clinic',
    });
    expect(router.back).toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});
