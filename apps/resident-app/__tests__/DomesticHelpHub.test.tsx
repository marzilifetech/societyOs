/**
 * Domestic help: the resident's cook, maid and driver, with today's
 * attendance marked from the list.
 *
 * What would make these fail: today's Present / Absent buttons that a
 * screen reader cannot tell apart from each other's helper, or read as
 * chosen; a mark that waits for the server before it shows, or a failed one
 * that pops an alert (or keeps claiming a mark the server never took); an
 * empty list with nowhere to go but a "+ Add" in the corner; a load failure
 * shown as an empty list.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.unmock('@tanstack/react-query');
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...a: unknown[]) => mockPush(...a),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  },
  useSegments: () => [],
  useFocusEffect: () => {},
}));
const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import DomesticHelpScreen from '../app/domestic-help';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const HELPERS = [
  { id: 'h1', name: 'Lakshmi Devi', role: 'MAID', presentToday: true },
  { id: 'h2', name: 'Ramesh Kumar', role: 'DRIVER', presentToday: null },
];

function renderHub() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <DomesticHelpScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

/** One helper's "today" choice, found by the group's name. */
const today = (name: string) => within(screen.getByLabelText(`Today, ${name}`));

let alertSpy: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  // A server that remembers today's marks, as the real one does.
  let server = HELPERS.map((h) => ({ ...h }));
  mockGet.mockImplementation(() => Promise.resolve(server));
  mockPost.mockImplementation((path: string, body: { status: string }) => {
    const id = path.split('/')[2];
    server = server.map((h) =>
      h.id === id ? { ...h, presentToday: body.status === 'PRESENT' } : h,
    );
    return Promise.resolve({});
  });
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('lists each helper with their role, and today’s mark as a choice per helper', async () => {
  renderHub();
  expect(await screen.findByText('Lakshmi Devi')).toBeTruthy();
  expect(screen.getByText('Maid')).toBeTruthy();
  expect(
    today('Lakshmi Devi').getByRole('radio', { name: 'Present' }).props.accessibilityState,
  ).toMatchObject({ checked: true });
  expect(
    today('Ramesh Kumar').getByRole('radio', { name: 'Present' }).props.accessibilityState,
  ).toMatchObject({ checked: false });
  expect(
    today('Ramesh Kumar').getByRole('radio', { name: 'Absent' }).props.accessibilityState,
  ).toMatchObject({ checked: false });
});

it('marking shows before the server answers, saves for today, and says so', async () => {
  renderHub();
  await screen.findByText('Ramesh Kumar');
  // Hold the server's answer, so the mark can only come from the screen.
  const server = mockPost.getMockImplementation()!;
  let answer!: () => void;
  mockPost.mockImplementationOnce(
    (...args: Parameters<typeof server>) =>
      new Promise((resolve) => {
        answer = () => resolve(server(...args));
      }),
  );
  const absent = () => today('Ramesh Kumar').getByRole('radio', { name: 'Absent' });

  fireEvent.press(absent());
  // react-query renders the optimistic mark on its own timer tick, which can
  // land after act() returns on a loaded machine: wait for it, don't race it.
  await waitFor(() => expect(absent().props.accessibilityState).toMatchObject({ checked: true }));
  expect(mockPost).toHaveBeenCalledWith('/domestic-help/h2/attendance', {
    date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    status: 'ABSENT',
  });
  expect(screen.queryByText(/Ramesh Kumar marked absent/)).toBeNull();

  await act(async () => answer());
  expect(await screen.findByText(/Ramesh Kumar marked absent/)).toBeTruthy();
});

it('a failed mark goes back and says so, without an alert', async () => {
  mockPost.mockRejectedValueOnce(new Error('Network Error'));
  renderHub();
  await screen.findByText('Ramesh Kumar');
  await act(async () => {
    fireEvent.press(today('Ramesh Kumar').getByRole('radio', { name: 'Present' }));
  });
  expect(await screen.findByText(/Not saved/)).toBeTruthy();
  expect(
    today('Ramesh Kumar').getByRole('radio', { name: 'Present' }).props.accessibilityState,
  ).toMatchObject({ checked: false });
  expect(alertSpy).not.toHaveBeenCalled();
});

it('opens a helper for their month and payments', async () => {
  renderHub();
  fireEvent.press(await screen.findByRole('button', { name: /^Lakshmi Devi, Maid/ }));
  expect(mockPush).toHaveBeenCalledWith('/domestic-help/h1');
});

it('with nobody registered, says how to add someone', async () => {
  mockGet.mockResolvedValue([]);
  renderHub();
  expect(await screen.findByText('No domestic help yet')).toBeTruthy();
  fireEvent.press(screen.getAllByRole('button', { name: 'Add a helper' })[0]);
  expect(mockPush).toHaveBeenCalledWith('/domestic-help/add');
});

it('a failed load is an error with a retry, not an empty list', async () => {
  mockGet.mockRejectedValue(new Error('Network Error'));
  renderHub();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.queryByText('No domestic help yet')).toBeNull();
});
