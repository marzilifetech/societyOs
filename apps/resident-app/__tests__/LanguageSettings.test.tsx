/**
 * Settings → Language (Android only; see src/lib/features.ts). The app has
 * no translations yet, so the screen stores a choice for later and says so.
 *
 * What would make these fail: the stored language not arriving selected; a
 * list a screen reader reads as eight "Select …" buttons with no way to tell
 * which one is chosen; a save that pops a blocking alert promising a restart
 * will change the language (nothing reads the choice yet); a failed save
 * that still claims success.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastHost } from '@marzi/ui-native';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: () => mockBack(), replace: jest.fn(), canGoBack: () => true },
  useSegments: () => [],
  Redirect: () => null,
}));
jest.mock('../src/lib/features', () => ({
  ...jest.requireActual('../src/lib/features'),
  UNFINISHED_SCREENS_ENABLED: true,
}));

import LanguageScreen from '../app/settings/language';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

async function renderScreen() {
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>
        <ToastHost>
          <LanguageScreen />
        </ToastHost>
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
  // The stored choice is read after the first render.
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

const radio = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) });

let alertSpy: jest.SpyInstance;
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

it('the stored language arrives selected, and each choice says whether it is', async () => {
  await AsyncStorage.setItem('app_language', 'hi');
  await renderScreen();
  expect(radio('Hindi').props.accessibilityState).toMatchObject({ checked: true });
  expect(radio('English').props.accessibilityState).toMatchObject({ checked: false });
  expect(screen.getAllByRole('radio')).toHaveLength(8);
});

it('says plainly that the app is still in English', async () => {
  await renderScreen();
  expect(screen.getByText(/English for now/)).toBeTruthy();
});

it('saving a new choice stores it and says so, without a blocking alert', async () => {
  await renderScreen();
  fireEvent.press(radio('Tamil'));
  expect(radio('Tamil').props.accessibilityState).toMatchObject({ checked: true });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  });
  expect(await AsyncStorage.getItem('app_language')).toBe('ta');
  expect(await screen.findByText(/Saved/)).toBeTruthy();
  expect(mockBack).toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});

it('a failed save says it did not stick and stays on the screen', async () => {
  await renderScreen();
  fireEvent.press(radio('Bengali'));
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  });
  expect(await screen.findByText(/Not saved/)).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
  expect(alertSpy).not.toHaveBeenCalled();
});
