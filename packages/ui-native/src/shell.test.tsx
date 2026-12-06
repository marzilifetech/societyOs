/**
 * The app shell: what a reader sees when the app crashes, is too old to run,
 * or is still starting.
 *
 * The rules being pinned: a crash is explained in plain words, not as a stack
 * trace (the detail is one tap away, for support); reporting it is
 * acknowledged instead of silently resetting; an update blocker names the app
 * and still says what to do when the store cannot be opened; a slow launch
 * shows a spinner, then words, and a fast one shows neither.
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useContext } from 'react';
import { Linking, StyleSheet, Text as RNText } from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { palette, tonesDarkResolved, warm } from '@marzi/tokens/native';
import type {
  AppUpdateGateProps,
  AppUpdatePolicy,
  BootScreenProps,
  ComponentContract,
  ErrorBoundaryProps,
} from '@marzi/ui-core';

import { AppUpdateBanner } from './AppUpdateBanner';
import { AppUpdateGate } from './AppUpdateGate';
import { BootScreen, REASSURE_DELAY_MS, SPINNER_DELAY_MS } from './BootScreen';
import { ErrorBoundary } from './ErrorBoundary';
import { TokensProvider } from './useTokens';

const contracts: [ComponentContract<AppUpdateGateProps>, ComponentContract<BootScreenProps>] = [
  AppUpdateGate,
  BootScreen,
];
void contracts;
// A class component cannot be a function contract; check its props instead.
const boundaryProps: ErrorBoundaryProps = { children: null };
void (<ErrorBoundary {...boundaryProps} />);

function Boom({ message = 'Cannot read properties of undefined' }: { message?: string }): never {
  throw new Error(message);
}

describe('ErrorBoundary', () => {
  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    // React logs every caught render error; the noise is expected here.
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => consoleError.mockRestore());

  it('renders the app when nothing throws', () => {
    render(
      <ErrorBoundary>
        <RNText>Home</RNText>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Home')).toBeTruthy();
  });

  it('explains a crash in plain words; the technical message is one tap away', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText('Cannot read properties of undefined')).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Cannot read properties of undefined')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide details' })).toBeTruthy();
  });

  it('reports each crash once, with the component stack', () => {
    const onError = jest.fn();
    render(
      <ErrorBoundary onError={onError}>
        <Boom message="crash!" />
      </ErrorBoundary>,
    );
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'crash!' }),
      // The component stack, for Sentry; its frame names vary by bundler.
      expect.stringContaining('ErrorBoundary'),
    );
  });

  it('still shows the crash screen when reporting itself throws (Sentry down)', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <ErrorBoundary
        onError={() => {
          throw new Error('Sentry down');
        }}
      >
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('"Try again" renders the app again', () => {
    let broken = true;
    function Flaky() {
      if (broken) throw new Error('once');
      return <RNText>Recovered</RNText>;
    }
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    );
    broken = false;
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered')).toBeTruthy();
  });

  it('offers reporting only when the app can send a report', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.queryByRole('button', { name: 'Report this problem' })).toBeNull();
  });

  it('acknowledges a report, and does not throw the reader back into the crash', () => {
    const onReport = jest.fn();
    render(
      <ErrorBoundary onReport={onReport}>
        <Boom message="user-visible" />
      </ErrorBoundary>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Report this problem' }));
    expect(onReport).toHaveBeenCalledWith(expect.objectContaining({ message: 'user-visible' }));
    expect(screen.getByText(/Thank you/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report this problem' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('says so when a report could not be sent, instead of thanking the reader', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(
      <ErrorBoundary
        onReport={() => {
          throw new Error('offline');
        }}
      >
        <Boom />
      </ErrorBoundary>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Report this problem' }));
    expect(screen.queryByText(/Thank you/)).toBeNull();
    expect(screen.getByText(/could not send/i)).toBeTruthy();
    warn.mockRestore();
  });

  it('keeps clear of the notch inside a SafeAreaProvider, and renders outside one', () => {
    const metrics = {
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 47, right: 0, bottom: 34, left: 0 },
    };
    const { unmount } = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      </SafeAreaProvider>,
    );
    const style = StyleSheet.flatten(
      screen.getByTestId('crash-screen').props.contentContainerStyle,
    );
    expect(style.paddingTop).toBeGreaterThan(47);
    expect(style.paddingBottom).toBeGreaterThan(34);
    unmount();

    // Both apps mount the boundary ABOVE their SafeAreaProvider. There the
    // real useSafeAreaInsets() throws (the jest mock does not, so make it), and
    // a crash screen that throws is a white screen.
    jest.mocked(useSafeAreaInsets).mockImplementation(() => {
      const insets = useContext(SafeAreaInsetsContext);
      if (!insets) throw new Error('No safe area value available');
      return insets;
    });
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('crash-screen')).toBeTruthy();
  });

  it('renders without a TokensProvider — it may sit above the one that crashed', () => {
    render(
      <ErrorBoundary>
        <TokensProvider scale="senior">
          <Boom />
        </TokensProvider>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });
});

describe('AppUpdateGate', () => {
  const policy = (level: AppUpdatePolicy['level'], message: string | null = null) => ({
    level,
    updateUrl: 'market://details?id=com.societyos.resident',
    updateMessage: message,
  });

  it.each([null, policy('none')])(
    'shows the app alone when there is nothing to update (%p)',
    (p) => {
      render(
        <AppUpdateGate policy={p} appName="Marzi">
          <RNText>Home</RNText>
        </AppUpdateGate>,
      );
      expect(screen.getByText('Home')).toBeTruthy();
      expect(screen.queryByText(/update/i)).toBeNull();
    },
  );

  it('nudges with a dismissible banner above the app when an update is recommended', () => {
    render(
      <AppUpdateGate policy={policy('flexible')} appName="Marzi">
        <RNText>Home</RNText>
      </AppUpdateGate>,
    );
    expect(screen.getByText('Home')).toBeTruthy();
    expect(screen.getByLabelText('A new version is available. Tap to update.')).toBeTruthy();
  });

  it('replaces the app with one clear action when an update is required', () => {
    render(
      <AppUpdateGate policy={policy('immediate')} appName="Marzi Staff">
        <RNText>Home</RNText>
      </AppUpdateGate>,
    );
    expect(screen.queryByText('Home')).toBeNull();
    expect(screen.getByRole('header')).toBeTruthy();
    expect(screen.getByText(/This version of Marzi Staff is too old/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update Marzi Staff now' })).toBeTruthy();
  });

  it("uses the server's words when it sends them", () => {
    render(
      <AppUpdateGate policy={policy('immediate', 'Payments need the new version.')} appName="Marzi">
        <RNText>Home</RNText>
      </AppUpdateGate>,
    );
    expect(screen.getByText('Payments need the new version.')).toBeTruthy();
  });

  it('opens the store', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(
      <AppUpdateGate policy={policy('immediate')} appName="Marzi">
        <RNText>Home</RNText>
      </AppUpdateGate>,
    );
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Update Marzi now' }));
    });
    expect(open).toHaveBeenCalledWith('market://details?id=com.societyos.resident');
    open.mockRestore();
  });

  it('says what to do by hand when the store cannot be opened', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    render(
      <AppUpdateGate policy={policy('immediate')} appName="Marzi">
        <RNText>Home</RNText>
      </AppUpdateGate>,
    );
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Update Marzi now' }));
    });
    expect(screen.getByText(/search for Marzi/i)).toBeTruthy();
    open.mockRestore();
  });
});

describe('AppUpdateBanner', () => {
  const height = (el: { props: { style?: unknown } }) => {
    const s = StyleSheet.flatten(el.props.style) as { height?: number; minHeight?: number };
    return Math.max(s.height ?? 0, s.minHeight ?? 0);
  };

  it.each([
    ['default', 48],
    ['senior', 56],
  ] as const)('gives the update row and its dismiss a full touch target (%s)', (scale, min) => {
    render(
      <TokensProvider scale={scale}>
        <AppUpdateBanner url="https://example.test/app" message="x" />
      </TokensProvider>,
    );
    const row = screen.getByLabelText('A new version is available. Tap to update.');
    expect(height(row)).toBeGreaterThanOrEqual(min);
    expect(height(screen.getByLabelText('Dismiss update notice for now'))).toBeGreaterThanOrEqual(
      min,
    );
  });

  it('takes the info tone of the scheme it is drawn in', () => {
    const { toJSON } = render(
      <TokensProvider scheme="dark">
        <AppUpdateBanner url="https://example.test/app" message="x" />
      </TokensProvider>,
    );
    const root = toJSON() as { props: { style?: unknown } };
    const style = StyleSheet.flatten(root.props.style as object) as { backgroundColor?: string };
    expect(style.backgroundColor).toBe(tonesDarkResolved.info.surface);
  });
});

describe('BootScreen', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is the splash colour with only the logo at first — no spinner flash on a fast launch', () => {
    render(<BootScreen background={warm.cream} logo={<RNText>logo</RNText>} />);
    expect(StyleSheet.flatten(screen.getByTestId('boot-screen').props.style)).toMatchObject({
      backgroundColor: warm.cream,
      alignItems: 'center',
      justifyContent: 'center',
    });
    expect(screen.getByText('logo')).toBeTruthy();
    expect(screen.queryByTestId('boot-spinner')).toBeNull();
  });

  it('defaults to the brand primary', () => {
    render(<BootScreen />);
    expect(StyleSheet.flatten(screen.getByTestId('boot-screen').props.style).backgroundColor).toBe(
      palette.primary,
    );
  });

  it('hands over from the native splash once it has drawn', () => {
    const onShown = jest.fn();
    render(<BootScreen onShown={onShown} />);
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner once launch is slow, then reassures in words', () => {
    render(<BootScreen />);
    act(() => {
      jest.advanceTimersByTime(SPINNER_DELAY_MS);
    });
    expect(screen.getByTestId('boot-spinner')).toBeTruthy();
    expect(screen.queryByText(/still loading/i)).toBeNull();

    act(() => {
      jest.advanceTimersByTime(REASSURE_DELAY_MS - SPINNER_DELAY_MS);
    });
    expect(screen.getByText('Please wait, still loading…')).toBeTruthy();
  });

  it('is announced as loading', () => {
    render(<BootScreen />);
    const root = screen.getByTestId('boot-screen');
    expect(root.props.accessibilityRole).toBe('progressbar');
    expect(root.props.accessibilityLabel).toBe('Loading, please wait');
  });

  it('leaves no timers behind', () => {
    const { unmount } = render(<BootScreen />);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });
});
