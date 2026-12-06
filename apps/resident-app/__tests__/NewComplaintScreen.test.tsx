/**
 * Complaints → Raise a complaint: choose what it is about, say what happened
 * if you like, add a photo, choose whether your name goes with it, and send.
 *
 * What would make these fail: a category chosen on the hub that cannot be
 * changed (the chips were hidden whenever one was passed in); Send enabled
 * before there is anything to send, or disabled without saying why; a label
 * posted instead of its wire value; a blank description posted instead of
 * the category's name; "anonymous" lost; a refused photo permission or a
 * failed send shown as a pop-up, or clearing what was typed; success leaving
 * the resident on a sheet instead of the complaint's tracker.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

// The setup file stubs react-query; sending IS a mutation.
jest.unmock('@tanstack/react-query');
const mockParams: { category?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useSegments: () => [],
}));
const mockPermission = jest.fn();
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: () => mockPermission(),
  launchImageLibraryAsync: jest.fn(),
  MediaTypeOptions: { Images: 'Images' },
}));
jest.mock('../src/lib/photo-upload', () => ({ uploadViaMedia: jest.fn() }));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { post: (...args: unknown[]) => mockPost(...args) } }));

import NewComplaintScreen from '../app/complaints/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NewComplaintScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const NOISE = 'Noise. Loud music, parties or construction.';
const NEIGHBOUR = 'Neighbour. A problem with a neighbour.';
const checked = (name: string) =>
  screen.getByRole('radio', { name }).props.accessibilityState?.checked;
const send = () => screen.getByRole('button', { name: 'Send complaint' });

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  delete mockParams.category;
  mockPost.mockResolvedValue({ id: 'c-1' });
  mockPermission.mockResolvedValue({ status: 'denied' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('a category chosen on the hub arrives selected, and can still be changed', () => {
  mockParams.category = 'NOISE';
  renderForm();
  expect(checked(NOISE)).toBe(true);
  fireEvent.press(screen.getByRole('radio', { name: NEIGHBOUR }));
  expect(checked(NEIGHBOUR)).toBe(true);
  expect(checked(NOISE)).toBe(false);
});

it('a link from an older build, naming the label, also arrives selected', () => {
  mockParams.category = 'Neighbour';
  renderForm();
  expect(checked(NEIGHBOUR)).toBe(true);
});

it('Send waits for a category, and says why', () => {
  renderForm();
  expect(send().props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByText('Choose what the complaint is about.')).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: NOISE }));
  expect(send().props.accessibilityState).toMatchObject({ disabled: false });
});

it('sends the wire value, what happened and anonymity, then opens the tracker', async () => {
  renderForm();
  fireEvent.press(screen.getByRole('radio', { name: NEIGHBOUR }));
  fireEvent.changeText(
    screen.getByLabelText('What happened? (optional)'),
    'Car parked across my gate',
  );
  fireEvent.press(screen.getByRole('switch', { name: 'Keep my name private' }));
  await act(async () => {
    fireEvent.press(send());
  });
  expect(mockPost).toHaveBeenCalledWith('/complaints', {
    category: 'NEIGHBOR',
    title: 'Neighbour',
    description: 'Car parked across my gate',
    isAnonymous: true,
  });
  expect(router.replace).toHaveBeenCalledWith('/complaints/c-1');
  expect(await screen.findByText(/Complaint sent/)).toBeTruthy();
});

it('without details, the complaint still says what it is about', async () => {
  mockParams.category = 'NOISE';
  renderForm();
  await act(async () => {
    fireEvent.press(send());
  });
  expect(mockPost).toHaveBeenCalledWith('/complaints', {
    category: 'NOISE',
    title: 'Noise',
    description: 'Noise',
    isAnonymous: false,
  });
});

it('a refused photo permission is said in words, not a pop-up', async () => {
  renderForm();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Add a photo' }));
  });
  expect(await screen.findByText(/allow photo access/i)).toBeTruthy();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failure is said in a toast, and keeps what was typed', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderForm();
  fireEvent.press(screen.getByRole('radio', { name: NOISE }));
  fireEvent.changeText(screen.getByLabelText('What happened? (optional)'), 'Drilling at 7am');
  await act(async () => {
    fireEvent.press(send());
  });
  expect(await screen.findByText(/Network Error/)).toBeTruthy();
  expect(screen.getByLabelText('What happened? (optional)').props.value).toBe('Drilling at 7am');
  expect(router.replace).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});
