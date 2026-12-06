/**
 * apps/resident-app/src/components/ErrorBoundary.tsx — the resident app's
 * crash screen: the shared ui-native ErrorBoundary, wired to Sentry and the
 * native splash.
 *
 * What would make these fail: the crash not reaching Sentry (with its
 * component stack), the native splash left covering the crash screen when the
 * root layout dies before hiding it, a user report sent without its tag, or a
 * Sentry outage turning the crash screen itself into a white screen.
 */

jest.mock('expo-splash-screen', () => ({
  hideAsync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../src/lib/sentry', () => ({
  Sentry: { captureException: jest.fn() },
}));

import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import React from 'react';
import { Text } from 'react-native';

import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { Sentry } from '../src/lib/sentry';

const mockCapture = Sentry.captureException as jest.Mock;

// React logs every caught render error; these tests cause them on purpose.
let consoleError: jest.SpyInstance;
let consoleWarn: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
  consoleWarn.mockRestore();
});

function Boom({ message = 'test error' }: { message?: string }): React.ReactElement {
  throw new Error(message);
}

function Fine() {
  return <Text>All good</Text>;
}

describe('ErrorBoundary', () => {
  it('renders its children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <Fine />
      </ErrorBoundary>,
    );
    expect(screen.getByText('All good')).toBeTruthy();
    expect(mockCapture).not.toHaveBeenCalled();
  });

  it('shows the crash screen, with the error only on request', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText('test error')).toBeNull();
    fireEvent.press(screen.getByText('Show details'));
    expect(screen.getByText('test error')).toBeTruthy();
  });

  it('sends the crash to Sentry with its component stack', () => {
    render(
      <ErrorBoundary>
        <Boom message="crash!" />
      </ErrorBoundary>,
    );
    expect(mockCapture).toHaveBeenCalledTimes(1);
    expect(mockCapture).toHaveBeenCalledWith(expect.objectContaining({ message: 'crash!' }), {
      extra: { componentStack: expect.any(String) },
    });
  });

  it('hides the native splash, so a crash before launch finishes is still seen', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
  });

  it('"Try again" shows the screen again', () => {
    const { rerender } = render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    // Swap to children that no longer throw, so the retry does not crash again.
    rerender(
      <ErrorBoundary>
        <Fine />
      </ErrorBoundary>,
    );
    fireEvent.press(screen.getByText('Try again'));
    expect(screen.getByText('All good')).toBeTruthy();
  });

  it('"Report this problem" sends a tagged user report and says so', () => {
    render(
      <ErrorBoundary>
        <Boom message="user-visible error" />
      </ErrorBoundary>,
    );
    fireEvent.press(screen.getByText('Report this problem'));
    expect(mockCapture).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'user-visible error' }),
      { tags: { source: 'user-report' } },
    );
    expect(screen.getByText(/The Marzi team has been told/)).toBeTruthy();
    expect(screen.queryByText('Report this problem')).toBeNull();
  });

  it('still shows the crash screen when Sentry itself throws', () => {
    mockCapture.mockImplementationOnce(() => {
      throw new Error('Sentry down');
    });
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });

  it('says a report could not be sent when Sentry throws on it', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    mockCapture.mockImplementationOnce(() => {
      throw new Error('Sentry down');
    });
    fireEvent.press(screen.getByText('Report this problem'));
    expect(screen.getByText(/could not send the report/)).toBeTruthy();
  });
});
