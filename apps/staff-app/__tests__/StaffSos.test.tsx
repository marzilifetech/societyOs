/**
 * Staff → Emergency / SOS, on the design system.
 *
 * What would make these fail: a permission dialog or a slow GPS fix standing
 * between the guard and the alert (location is asked with prompt: false and
 * a 4 s limit, and the alert goes without it); a failed send shown as a
 * dismissable alert, or not at all; the optional note not reaching the alert
 * it belongs to, or being required; light-only colours at night.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { palettes } from '@marzi/tokens/native';
import { ToastHost } from '@marzi/ui-native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));
const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockPost = jest.fn();
const mockPatch = jest.fn();
jest.mock('../src/lib/api', () => ({
  api: {
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));
const mockGetPosition = jest.fn();
jest.mock('../src/lib/geo', () => ({
  getPosition: (...args: unknown[]) => mockGetPosition(...args),
}));

import SosScreen from '../app/sos';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderSos = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ToastHost>
          <SosScreen />
        </ToastHost>
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );

async function pressSos() {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Send SOS' }));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScheme.colorScheme = 'light';
  mockGetPosition.mockResolvedValue({ ok: true, position: { lat: 18.5, lng: 73.8 } });
  mockPost.mockResolvedValue({ id: 'a1' });
  mockPatch.mockResolvedValue({});
});

it('sends the alert with the location, never waiting on a permission prompt', async () => {
  renderSos();
  await pressSos();
  expect(mockGetPosition).toHaveBeenCalledWith({ prompt: false, timeoutMs: 4000 });
  expect(mockPost).toHaveBeenCalledWith('/sos/staff', { lat: 18.5, lng: 73.8 });
  expect(screen.getByText('home.sosModalTitle')).toBeTruthy();
});

it('sends it without a location when there is none', async () => {
  mockGetPosition.mockResolvedValue({ ok: false, reason: 'permission' });
  renderSos();
  await pressSos();
  expect(mockPost).toHaveBeenCalledWith('/sos/staff', {});
});

it('says on screen when the alert did not go', async () => {
  mockPost.mockRejectedValue(new Error('Network Error'));
  renderSos();
  await pressSos();
  expect(screen.getByText('home.alertSosFailTitle')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send SOS' })).toBeTruthy();
});

it('adds the optional note to the alert just sent', async () => {
  renderSos();
  await pressSos();
  fireEvent.changeText(screen.getByLabelText('home.noteOptional'), 'Flat B-1202, need help');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'home.sendNote' }));
  });
  expect(mockPatch).toHaveBeenCalledWith('/sos/a1/note', { note: 'Flat B-1202, need help' });
  expect(screen.getByText(/home.alertNoteSentTitle/)).toBeTruthy();
});

it('lets the note be skipped', async () => {
  renderSos();
  await pressSos();
  fireEvent.press(screen.getByRole('button', { name: 'home.skip' }));
  expect(mockPatch).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('home.noteOptional')).toBeNull();
});

it('draws from the dark palette at night', () => {
  mockScheme.colorScheme = 'dark';
  renderSos();
  const bg = StyleSheet.flatten(screen.getByTestId('staff-sos').props.style).backgroundColor;
  expect(bg).toBe(palettes.dark.background);
});
