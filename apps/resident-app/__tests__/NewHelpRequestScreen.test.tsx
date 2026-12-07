/**
 * Concierge → Request help: choose what you need, add details and a time if
 * you like, and send it to the desk.
 *
 * What would make these fail: a category chosen on the hub arriving
 * unselected (the hub passed a label the form could not match); a category
 * the resident cannot change once chosen; Send enabled before there is
 * anything to send, or disabled without saying why; the wrong category, or
 * a label instead of its wire value, posted; a blank description posted
 * instead of the category's name; the preferred time lost; a failure shown
 * as a pop-up, or clearing what was typed; success leaving the resident on a
 * dead form instead of the request's tracker.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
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
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { post: (...args: unknown[]) => mockPost(...args) } }));

import NewHelpRequestScreen from '../app/help-requests/new';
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
            <NewHelpRequestScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const PACKAGE = 'Package Pickup. Collect a parcel or package.';
const LIFTING = 'Heavy Lifting. Move furniture or appliances.';
const checked = (name: string) =>
  screen.getByRole('radio', { name }).props.accessibilityState?.checked;
const send = () => screen.getByRole('button', { name: 'Send request' });

let alertSpy: jest.SpyInstance;
beforeEach(async () => {
  jest.clearAllMocks();
  delete mockParams.category;
  await AsyncStorage.clear();
  mockPost.mockResolvedValue({ id: 'hr-1' });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('a category chosen on the hub arrives selected, and can still be changed', () => {
  mockParams.category = 'COURIER';
  renderForm();
  expect(checked(PACKAGE)).toBe(true);
  fireEvent.press(screen.getByRole('radio', { name: LIFTING }));
  expect(checked(LIFTING)).toBe(true);
  expect(checked(PACKAGE)).toBe(false);
});

it('a link from an older build, naming the label, also arrives selected', () => {
  mockParams.category = 'Package Pickup';
  renderForm();
  expect(checked(PACKAGE)).toBe(true);
});

it('Send waits for a category, and says why', () => {
  renderForm();
  expect(send().props.accessibilityState).toMatchObject({ disabled: true });
  expect(screen.getByText('Choose what you need help with.')).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: LIFTING }));
  expect(send().props.accessibilityState).toMatchObject({ disabled: false });
});

it('sends the category, details and time, then opens the tracker', async () => {
  renderForm();
  fireEvent.press(screen.getByRole('radio', { name: LIFTING }));
  fireEvent.changeText(screen.getByLabelText('Details (optional)'), 'Sofa to 3rd floor');
  fireEvent.press(screen.getByRole('radio', { name: 'Within 1 hour' }));
  await act(async () => {
    fireEvent.press(send());
  });
  expect(mockPost).toHaveBeenCalledWith('/concierge', {
    type: 'HEAVY_LIFTING',
    description: 'Sofa to 3rd floor',
    preferredTime: 'Within 1 hour',
  });
  expect(router.replace).toHaveBeenCalledWith('/help-requests/hr-1');
  expect(await screen.findByText(/Request sent/)).toBeTruthy();
});

it('without details, the request still says what it is for', async () => {
  mockParams.category = 'COURIER';
  renderForm();
  await act(async () => {
    fireEvent.press(send());
  });
  expect(mockPost).toHaveBeenCalledWith('/concierge', {
    type: 'COURIER',
    description: 'Package Pickup',
  });
});

it('a failure is said in a toast, and keeps what was typed', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderForm();
  fireEvent.press(screen.getByRole('radio', { name: LIFTING }));
  fireEvent.changeText(screen.getByLabelText('Details (optional)'), 'Sofa to 3rd floor');
  await act(async () => {
    fireEvent.press(send());
  });
  expect(await screen.findByText(/Network Error/)).toBeTruthy();
  expect(screen.getByLabelText('Details (optional)').props.value).toBe('Sofa to 3rd floor');
  expect(router.replace).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('what was typed is kept after leaving, and not after sending', async () => {
  mockParams.category = 'COURIER';
  const settle = () => act(async () => {});
  const first = renderForm();
  await settle();
  fireEvent.changeText(screen.getByLabelText('Details (optional)'), 'Two boxes at the gate');
  first.unmount();
  await settle();
  const second = renderForm();
  await settle();
  expect(screen.getByLabelText('Details (optional)').props.value).toBe('Two boxes at the gate');

  await act(async () => {
    fireEvent.press(send());
  });
  second.unmount();
  await settle();
  renderForm();
  await settle();
  expect(screen.getByLabelText('Details (optional)').props.value).toBe('');
});
