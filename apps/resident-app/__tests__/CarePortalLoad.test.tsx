/**
 * Opening Marzi Care when the page will not load. The WebView used to show
 * the platform's own "Webpage not available" page, or nothing, with no way
 * back on a phone without a back button. Now the app says it did not open,
 * offers "Try again", and a way back to Home.
 *
 * What would make these fail: dropping the WebView's onError/onHttpError
 * handling; a retry that does not load the page again; a failure state with
 * no way out; treating the portal's own 4xx pages as the app's failure.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { act } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Redirect: () => null,
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ url: 'https://society-admin-dev.marzitech.in/care' }),
}));
jest.mock('../src/lib/features', () => ({ CARE_PORTAL_ENABLED: true }));
jest.mock('../src/lib/api', () => ({ api: { post: jest.fn() } }));

/** The two load handlers the screen gives the WebView. */
type LoadHandlers = { onError: (e: object) => void; onHttpError: (e: object) => void };
let mockWebViewProps: LoadHandlers | null = null;
let mockMounts = 0;
jest.mock('react-native-webview', () => {
  const { forwardRef, useEffect } = jest.requireActual('react');
  return {
    WebView: forwardRef((props: LoadHandlers) => {
      mockWebViewProps = props;
      useEffect(() => {
        mockMounts += 1;
      }, []);
      return null;
    }),
  };
});

import PlusScreen from '../app/plus';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

function renderPortal() {
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <DesignSystemRoot fontsReady>
        <PlusScreen />
      </DesignSystemRoot>
    </SafeAreaProvider>,
  );
}

const failToLoad = () =>
  act(() => {
    mockWebViewProps!.onError({ nativeEvent: { description: 'net::ERR_INTERNET_DISCONNECTED' } });
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  mockWebViewProps = null;
  mockMounts = 0;
});

it('says the portal did not open when the page fails to load', () => {
  renderPortal();
  failToLoad();

  expect(screen.getByText('Marzi Care did not open')).toBeTruthy();
  expect(screen.getByText('Check your internet connection, then try again.')).toBeTruthy();
});

it('loads the page again on "Try again"', () => {
  renderPortal();
  failToLoad();
  expect(mockMounts).toBe(1);

  fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

  expect(screen.queryByText('Marzi Care did not open')).toBeNull();
  expect(mockMounts).toBe(2);
});

it('offers a way back to Home', () => {
  renderPortal();
  failToLoad();

  fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('lands on Home when there is nothing to go back to', () => {
  mockRouter.canGoBack.mockReturnValue(false);
  renderPortal();
  failToLoad();

  fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
  expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)');
});

it('a server failure counts as not opening; the portal’s own 404 page does not', () => {
  renderPortal();
  act(() => {
    mockWebViewProps!.onHttpError({ nativeEvent: { statusCode: 404 } });
  });
  expect(screen.queryByText('Marzi Care did not open')).toBeNull();

  act(() => {
    mockWebViewProps!.onHttpError({ nativeEvent: { statusCode: 503 } });
  });
  expect(screen.getByText('Marzi Care did not open')).toBeTruthy();
});
