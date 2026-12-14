/**
 * Staff → Report incident (BRD §3.1.1): what happened, how serious, in the
 * guard's words. HIGH and CRITICAL reach the office's phones at once.
 *
 * What would make these fail: a report sent with no type or a one-word
 * description; the type or severity the guard picked not reaching the server;
 * a silent success; a failure that wipes what the guard typed, or offers no
 * way to send it again; the guard not told which severities alert the office.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

jest.mock('nativewind', () => ({ useColorScheme: () => ({ colorScheme: 'light' }) }));

const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: { post: (...args: unknown[]) => mockPost(...args) },
}));

import NewIncidentScreen from '../app/incidents/new';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemRoot fontsReady>
          <ToastHost>
            <NewIncidentScreen />
          </ToastHost>
        </DesignSystemRoot>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

const submit = () => screen.getByRole('button', { name: 'Report incident' });
const typeWhatHappened = (text: string) =>
  fireEvent.changeText(screen.getByLabelText('What happened?'), text);

beforeEach(() => {
  mockPost.mockReset();
  (router.back as jest.Mock).mockClear();
});

it('is disabled until a type is picked and the description has ten characters', () => {
  renderScreen();
  expect(submit()).toBeDisabled();
  expect(screen.getByText('Still needed: type, what happened')).toBeTruthy();

  fireEvent.press(screen.getByRole('radio', { name: 'Theft' }));
  typeWhatHappened('Bike gone');
  expect(submit()).toBeDisabled();
  expect(screen.getByText('Still needed: a little more about what happened')).toBeTruthy();

  typeWhatHappened('Bike gone from B block stand');
  expect(submit()).toBeEnabled();
  expect(screen.queryByText(/Still needed/)).toBeNull();
});

it('posts the type, severity and description the guard chose', async () => {
  mockPost.mockResolvedValue({ data: { id: 'inc-1' } });
  renderScreen();
  fireEvent.press(screen.getByRole('radio', { name: 'Suspicious activity' }));
  fireEvent.press(screen.getByRole('radio', { name: 'High' }));
  typeWhatHappened('  Two men checking car doors in the basement  ');
  fireEvent.press(submit());
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/security/incidents', {
      type: 'SUSPICIOUS_ACTIVITY',
      severity: 'HIGH',
      description: 'Two men checking car doors in the basement',
    }),
  );
});

it('is Low unless the guard says otherwise', async () => {
  mockPost.mockResolvedValue({ data: { id: 'inc-2' } });
  renderScreen();
  expect(screen.getByRole('radio', { name: 'Low' }).props.accessibilityState).toMatchObject({
    checked: true,
  });
  fireEvent.press(screen.getByRole('radio', { name: 'Other' }));
  typeWhatHappened('Gate light flickering at night');
  fireEvent.press(submit());
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(
      '/security/incidents',
      expect.objectContaining({ type: 'OTHER', severity: 'LOW' }),
    ),
  );
});

it('says which severities alert the office at once', () => {
  renderScreen();
  expect(screen.getByText('The office will see it in their security list.')).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: 'Critical' }));
  expect(screen.getByText('The office is alerted on their phones at once.')).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: 'Medium' }));
  expect(screen.getByText('The office will see it in their security list.')).toBeTruthy();
});

it('says "Reported to the office" and goes back on success', async () => {
  mockPost.mockResolvedValue({ data: { id: 'inc-3' } });
  renderScreen();
  fireEvent.press(screen.getByRole('radio', { name: 'Vandalism' }));
  typeWhatHappened('Lift mirror scratched in C block');
  fireEvent.press(submit());
  expect(await screen.findByText('Reported to the office')).toBeTruthy();
  expect(router.back).toHaveBeenCalled();
});

it('keeps what was typed after a failure and offers to try again', async () => {
  mockPost.mockRejectedValueOnce(new Error('Server busy')).mockResolvedValueOnce({ data: {} });
  renderScreen();
  fireEvent.press(screen.getByRole('radio', { name: 'Emergency' }));
  fireEvent.press(screen.getByRole('radio', { name: 'Critical' }));
  typeWhatHappened('Smoke from the generator room');
  fireEvent.press(submit());

  expect(await screen.findByText('Not reported')).toBeTruthy();
  expect(screen.getByText('Server busy')).toBeTruthy();
  expect(screen.getByLabelText('What happened?').props.value).toBe('Smoke from the generator room');
  expect(router.back).not.toHaveBeenCalled();

  fireEvent.press(screen.getByRole('link', { name: 'Try again' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2));
  expect(mockPost.mock.calls[1][1]).toEqual({
    type: 'EMERGENCY',
    severity: 'CRITICAL',
    description: 'Smoke from the generator room',
  });
  expect(await screen.findByText('Reported to the office')).toBeTruthy();
});
