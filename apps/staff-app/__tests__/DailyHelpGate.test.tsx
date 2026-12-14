/**
 * Daily help at the gate (BRD 3.1.1 "domestic help … with recurring
 * approvals"): the helpers residents let in without a call, and letting one
 * in, which tells the flat.
 *
 * What would make these fail: a failed load shown as an empty list; a helper
 * let in without the guard confirming; the flat not named before it is told;
 * a second "Let in" offered for someone already in; a failed let-in reported
 * as done; a storage key loaded as if it were a photo; the search not reaching
 * the server.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import DailyHelpGateScreen from '../app/daily-help';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <DailyHelpGateScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const LIST = '/staff/daily-help';
const SUNITA = {
  id: 'dh-1',
  name: 'Sunita Devi',
  role: 'COOK',
  photoUrl: 'https://media.example.test/helpers/sunita.jpg',
  flat: 'B-204',
  inToday: true,
};
const RAJU = {
  id: 'dh-2',
  name: 'Raju',
  role: 'DRIVER',
  photoUrl: 'uploads/raju.jpg',
  flat: 'A-101',
  inToday: false,
};

function serve(routes: Record<string, () => Promise<unknown>>) {
  mockGet.mockImplementation((path: string) => {
    const route = routes[path];
    return route ? route() : Promise.reject(new Error(`unexpected ${path}`));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
});

it('shows placeholders while it loads, not an empty list', () => {
  serve({ [LIST]: () => new Promise(() => undefined) });
  renderScreen();
  expect(screen.getByTestId('daily-help-loading')).toBeTruthy();
  expect(screen.queryByText('No approved helpers yet')).toBeNull();
});

it('says when the list could not be loaded, and Try again asks again', async () => {
  let fail = true;
  serve({
    [LIST]: () =>
      fail ? Promise.reject(new Error('Network request failed')) : Promise.resolve([RAJU]),
  });
  renderScreen();
  expect(await screen.findByText('Could not load daily help.')).toBeTruthy();
  fail = false;
  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Raju')).toBeTruthy();
});

it('with nobody approved, says so and points to Add entry', async () => {
  serve({ [LIST]: () => Promise.resolve([]) });
  renderScreen();
  expect(await screen.findByText('No approved helpers yet')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Add entry' }));
  expect(router.push).toHaveBeenCalledWith('/entry/new');
});

it('shows each helper’s role and flat; someone in today is marked, not offered Let in again', async () => {
  serve({ [LIST]: () => Promise.resolve([SUNITA, RAJU]) });
  renderScreen();
  expect(await screen.findByText('Sunita Devi')).toBeTruthy();
  expect(screen.getByText('Cook · Flat B-204')).toBeTruthy();
  expect(screen.getByText('Driver · Flat A-101')).toBeTruthy();
  expect(screen.getByText('In today')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Let Sunita Devi in' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Let Raju in' })).toBeTruthy();
});

it('shows a helper’s photo only from a web address, never a bare storage key', async () => {
  serve({ [LIST]: () => Promise.resolve([SUNITA, RAJU]) });
  renderScreen();
  await screen.findByText('Sunita Devi');
  expect(screen.getByTestId('photo-dh-1').props.source).toEqual({ uri: SUNITA.photoUrl });
  expect(screen.queryByTestId('photo-dh-2')).toBeNull();
});

it('asks the server for a name or a flat as the guard types it', async () => {
  serve({
    [LIST]: () => Promise.resolve([SUNITA, RAJU]),
    [`${LIST}?search=B-204`]: () => Promise.resolve([SUNITA]),
  });
  renderScreen();
  await screen.findByText('Raju');
  fireEvent.changeText(screen.getByLabelText('Find by name or flat'), ' B-204 ');
  await waitFor(() => expect(mockGet).toHaveBeenCalledWith(`${LIST}?search=B-204`));
  await waitFor(() => expect(screen.queryByText('Raju')).toBeNull());
  expect(screen.getByText('Sunita Devi')).toBeTruthy();
});

it('says when nobody matches the search', async () => {
  serve({
    [LIST]: () => Promise.resolve([RAJU]),
    [`${LIST}?search=Zed`]: () => Promise.resolve([]),
  });
  renderScreen();
  await screen.findByText('Raju');
  fireEvent.changeText(screen.getByLabelText('Find by name or flat'), 'Zed');
  expect(await screen.findByText('Nobody matches “Zed”')).toBeTruthy();
});

it('Let in names the flat first, then lets them in and says the flat was told', async () => {
  serve({ [LIST]: () => Promise.resolve([RAJU]) });
  mockPost.mockResolvedValueOnce({ id: 'dh-2', inToday: true, alreadyIn: false });
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Let Raju in' }));
  const dialog = screen.getByTestId('let-in-dialog');
  expect(
    within(dialog).getByText('Flat A-101 will be told, and today marked present.'),
  ).toBeTruthy();
  expect(mockPost).not.toHaveBeenCalled();
  fireEvent.press(within(dialog).getByRole('button', { name: 'Let in' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledWith(`${LIST}/dh-2/arrived`, {}));
  expect(await screen.findByText('Raju is in. Flat A-101 has been told.')).toBeTruthy();
  expect(await screen.findByText('In today')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Let Raju in' })).toBeNull();
});

it('someone already let in today is not announced twice', async () => {
  serve({ [LIST]: () => Promise.resolve([RAJU]) });
  mockPost.mockResolvedValueOnce({ id: 'dh-2', inToday: true, alreadyIn: true });
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Let Raju in' }));
  fireEvent.press(
    within(screen.getByTestId('let-in-dialog')).getByRole('button', { name: 'Let in' }),
  );
  expect(await screen.findByText('Raju was already in today.')).toBeTruthy();
});

it('Cancel lets nobody in', async () => {
  serve({ [LIST]: () => Promise.resolve([RAJU]) });
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Let Raju in' }));
  fireEvent.press(
    within(screen.getByTestId('let-in-dialog')).getByRole('button', { name: /cancel/i }),
  );
  expect(mockPost).not.toHaveBeenCalled();
});

it('a let-in the server refuses says why, and the button stays', async () => {
  serve({ [LIST]: () => Promise.resolve([RAJU]) });
  mockPost.mockRejectedValueOnce(
    new Error('This helper is not on the gate list. Call the flat before letting them in.'),
  );
  renderScreen();
  fireEvent.press(await screen.findByRole('button', { name: 'Let Raju in' }));
  fireEvent.press(
    within(screen.getByTestId('let-in-dialog')).getByRole('button', { name: 'Let in' }),
  );
  expect(
    await screen.findByText(
      'Could not let Raju in. This helper is not on the gate list. Call the flat before letting them in.',
    ),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Let Raju in' })).toBeTruthy();
  expect(screen.queryByText('In today')).toBeNull();
});

it('draws from the dark palette at night', async () => {
  mockScheme.colorScheme = 'dark';
  serve({ [LIST]: () => Promise.resolve([RAJU]) });
  renderScreen();
  await screen.findByText('Raju');
  const bg = StyleSheet.flatten(screen.getByTestId('staff-daily-help').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
