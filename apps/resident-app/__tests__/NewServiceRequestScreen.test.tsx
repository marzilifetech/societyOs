/**
 * Services → Book a service: what you need, the day, a time if you like,
 * what needs doing, then Book.
 *
 * What would make these fail: the service chosen on the tab not arriving
 * selected, or not changeable (the form had no picker, only the title);
 * Book enabled with nothing chosen, or disabled without saying why; the day
 * dropped when no time is picked (requests reached staff with no date); the
 * chosen time not sent; a failure as a pop-up, or clearing what was typed;
 * success leaving the resident on a sheet instead of the tracker; a resident
 * with no profile yet shown a form the backend would refuse.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

// The setup file stubs react-query; the guard and the booking ARE queries.
jest.unmock('@tanstack/react-query');
const mockParams: { category?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useSegments: () => [],
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import NewServiceRequestScreen from '../app/services/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

async function renderForm() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NewServiceRequestScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
  // Let the profile guard's query settle (react-query notifies on a timer).
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
  return view;
}

const PLUMBER = 'Plumber. Leaks, taps and drains.';
const ELECTRICIAN = 'Electrician. Lights, switches and wiring.';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const checked = (name: string) =>
  screen.getByRole('radio', { name }).props.accessibilityState?.checked;
const book = () => screen.getByRole('button', { name: 'Book the service' });

let alertSpy: jest.SpyInstance;
beforeEach(async () => {
  jest.clearAllMocks();
  delete mockParams.category;
  await AsyncStorage.clear();
  mockGet.mockResolvedValue({ id: 'r1' });
  mockPost.mockResolvedValue({ id: 'sr-1' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('the service chosen on the tab arrives selected, and can still be changed', async () => {
  mockParams.category = 'Plumber';
  await renderForm();
  expect(await screen.findByRole('radio', { name: PLUMBER })).toBeTruthy();
  expect(checked(PLUMBER)).toBe(true);
  fireEvent.press(screen.getByRole('radio', { name: ELECTRICIAN }));
  expect(checked(ELECTRICIAN)).toBe(true);
  expect(checked(PLUMBER)).toBe(false);
});

it('Book waits for a service, and says why', async () => {
  await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  expect(book().props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByText('Choose the service you need.')).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: PLUMBER }));
  expect(book().props.accessibilityState).toMatchObject({ disabled: false });
});

it('with no time picked, books the chosen day at any time', async () => {
  mockParams.category = 'Plumber';
  await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  await act(async () => {
    fireEvent.press(book());
  });
  expect(mockPost).toHaveBeenCalledWith('/service-requests', {
    category: 'Plumber',
    description: 'Plumber service request',
    preferredTime: expect.stringMatching(/, Any time$/),
  });
});

it('sends the day, time and details, then opens the tracker', async () => {
  mockParams.category = 'Plumber';
  await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  // Tomorrow, so the 9 AM slot is never already past whenever this runs.
  fireEvent.press(screen.getByRole('radio', { name: 'Tomorrow' }));
  fireEvent.press(screen.getByRole('radio', { name: '09:00 AM' }));
  fireEvent.changeText(screen.getByLabelText('What needs doing? (optional)'), 'Tap drips');
  await act(async () => {
    fireEvent.press(book());
  });
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  expect(mockPost).toHaveBeenCalledWith('/service-requests', {
    category: 'Plumber',
    description: 'Tap drips',
    preferredTime: `${tomorrow.getDate()} ${MONTHS[tomorrow.getMonth()]}, 09:00 AM`,
  });
  expect(router.replace).toHaveBeenCalledWith('/services/sr-1');
  expect(await screen.findByText(/Booked/)).toBeTruthy();
});

it('a failure is said in a toast, and keeps what was typed', async () => {
  mockParams.category = 'Plumber';
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  fireEvent.changeText(screen.getByLabelText('What needs doing? (optional)'), 'Tap drips');
  await act(async () => {
    fireEvent.press(book());
  });
  expect(await screen.findByText(/Network Error/)).toBeTruthy();
  expect(screen.getByLabelText('What needs doing? (optional)').props.value).toBe('Tap drips');
  expect(router.replace).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a resident with no profile yet is sent to finish it, not shown the form', async () => {
  mockGet.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
  await renderForm();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(auth)/pending-approval'));
  expect(mockGet).toHaveBeenCalledWith('/residents/me');
});

it('what was typed is kept after leaving, and not after booking', async () => {
  mockParams.category = 'Plumber';
  const first = await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  fireEvent.changeText(screen.getByLabelText('What needs doing? (optional)'), 'Tap drips');
  first.unmount();
  const second = await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  expect(screen.getByLabelText('What needs doing? (optional)').props.value).toBe('Tap drips');

  await act(async () => {
    fireEvent.press(book());
  });
  second.unmount();
  await renderForm();
  await screen.findByRole('radio', { name: PLUMBER });
  expect(screen.getByLabelText('What needs doing? (optional)').props.value).toBe('');
});
