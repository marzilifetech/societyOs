/**
 * Leaving Marzi Care. The portal's home screen had only a sign-out button, so a
 * resident inside the app had no way back to Home. Its "Home" button now posts
 * a close message, and the app closes the portal on it — but only for the Care
 * portal's own origin.
 */

import { render } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({
  // A getter: the factory runs before `mockRouter` is initialised.
  get router() {
    return mockRouter;
  },
  Redirect: () => null,
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ url: 'https://society-admin-dev.marzitech.in/care' }),
}));

jest.mock('../src/lib/features', () => ({ CARE_PORTAL_ENABLED: true }));
jest.mock('../src/lib/api', () => ({ api: { post: jest.fn() } }));

let mockWebViewProps: Record<string, any> = {};
jest.mock('react-native-webview', () => {
  const { forwardRef } = jest.requireActual('react');
  return {
    WebView: forwardRef((props: Record<string, any>) => {
      mockWebViewProps = props;
      return null;
    }),
  };
});

import PlusScreen from '../app/plus';
import { CARE_CLOSE_MESSAGE, isCareCloseMessage } from '../src/lib/care-portal';

const PORTAL = 'https://society-admin-dev.marzitech.in/care';
const CLOSE = JSON.stringify({ type: CARE_CLOSE_MESSAGE });

function renderPortal() {
  render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 47, left: 0, right: 0, bottom: 34 },
      }}
    >
      <PlusScreen />
    </SafeAreaProvider>,
  );
}

function postFromPortal(data: string, url = PORTAL) {
  mockWebViewProps.onMessage({ nativeEvent: { data, url } });
}

describe('Marzi Care — going back to Home', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRouter.canGoBack.mockReturnValue(true);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('listens for messages, which is also what lets the portal see it is in the app', () => {
    renderPortal();
    expect(typeof mockWebViewProps.onMessage).toBe('function');
  });

  it('returns to the screen it was opened from when the portal asks to close', () => {
    renderPortal();
    postFromPortal(CLOSE);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('lands on Home when there is nothing to go back to', () => {
    mockRouter.canGoBack.mockReturnValue(false);
    renderPortal();
    postFromPortal(CLOSE);
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)');
  });

  it('ignores the close message from any other site', () => {
    renderPortal();
    postFromPortal(CLOSE, 'https://evil.example.com/care');
    postFromPortal(CLOSE, 'https://society-admin-dev.marzitech.in.evil.example.com/care');
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('ignores other messages from the portal', () => {
    renderPortal();
    postFromPortal('hello');
    postFromPortal(JSON.stringify({ type: 'something-else' }));
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('matches the portal origin regardless of path and case', () => {
    expect(isCareCloseMessage(CLOSE, 'https://Society-Admin-Dev.marzitech.in/care/health')).toBe(
      true,
    );
    expect(isCareCloseMessage(CLOSE, '')).toBe(false);
  });
});
