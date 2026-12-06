/**
 * Screen states. Many screens showed a failed load as an empty list (AUDIT
 * R-45): "No visitors" when the truth was "we could not load them". AsyncState
 * renders the right thing for each state from ui-core's resolveAsyncState, and
 * each state says what to do next.
 */

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, StyleSheet, Text as RNText } from 'react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';

import { tones } from '@marzi/tokens/native';
import type {
  AsyncStateProps,
  BannerProps,
  ComponentContract,
  EmptyStateProps,
  ErrorStateProps,
  SkeletonProps,
} from '@marzi/ui-core';

import { AsyncState } from './AsyncState';
import { Banner } from './Banner';
import { OfflineBanner } from './OfflineBanner';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Skeleton } from './Skeleton';
import { resetReducedMotionCacheForTests } from './useReducedMotion';

const contracts: [
  ComponentContract<AsyncStateProps>,
  ComponentContract<BannerProps>,
  ComponentContract<EmptyStateProps>,
  ComponentContract<ErrorStateProps>,
  ComponentContract<SkeletonProps>,
] = [AsyncState, Banner, EmptyState, ErrorState, Skeleton];
void contracts;

const empty = { title: 'No visitors yet', body: 'Visitors you approve will show here.' };

describe('AsyncState', () => {
  it.each([
    ['loading', 'Loading'],
    ['error', 'Couldn’t load this'],
    ['offline', 'You’re offline'],
    ['empty', 'No visitors yet'],
  ] as const)('%s shows %s, not the content', (state, text) => {
    render(
      <AsyncState state={state} empty={empty} onRetry={jest.fn()}>
        <RNText>CONTENT</RNText>
      </AsyncState>,
    );
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    expect(screen.queryByText('CONTENT')).toBeNull();
  });

  it.each(['ready', 'refreshing'] as const)('%s shows the content', (state) => {
    render(
      <AsyncState state={state} empty={empty}>
        <RNText>CONTENT</RNText>
      </AsyncState>,
    );
    expect(screen.getByText('CONTENT')).toBeTruthy();
  });

  it('keeps the last good data on screen when a refresh failed, and says so', () => {
    render(
      <AsyncState state="stale" empty={empty} onRetry={jest.fn()}>
        <RNText>CONTENT</RNText>
      </AsyncState>,
    );
    expect(screen.getByText('CONTENT')).toBeTruthy();
    expect(screen.getByText(/Couldn’t refresh/)).toBeTruthy();
  });

  it('shows a skeleton shaped like the content while loading, when given one', () => {
    render(
      <AsyncState state="loading" empty={empty} loading={<RNText>SKELETON</RNText>}>
        <RNText>CONTENT</RNText>
      </AsyncState>,
    );
    expect(screen.getByText('SKELETON')).toBeTruthy();
  });
});

describe('ErrorState', () => {
  it('offers to try again, and is announced', () => {
    const onRetry = jest.fn();
    render(<ErrorState testID="e" onRetry={onRetry} />);
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
    expect(screen.getByTestId('e').props.accessibilityLiveRegion).toBe('polite');
  });

  it('blames the connection, not the app, when offline', () => {
    render(<ErrorState offline />);
    expect(screen.getByText('You’re offline')).toBeTruthy();
  });
});

describe('EmptyState', () => {
  it('says what to do next', () => {
    const onPress = jest.fn();
    render(<EmptyState title="No requests" action={{ label: 'Raise a request', onPress }} />);
    fireEvent.press(screen.getByRole('button', { name: 'Raise a request' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Banner', () => {
  it('uses the tone surface, is announced, and has a named dismiss button', () => {
    const onDismiss = jest.fn();
    render(<Banner testID="b" tone="warning" title="Water off 2–4 pm" onDismiss={onDismiss} />);
    expect(StyleSheet.flatten(screen.getByTestId('b').props.style).backgroundColor).toBe(
      tones.warning.surface,
    );
    expect(screen.getByTestId('b').props.accessibilityLiveRegion).toBe('polite');
    fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe('OfflineBanner', () => {
  it('says what is wrong and what to do, in the warning tone, and is announced', () => {
    render(<OfflineBanner />);
    const el = screen.getByTestId('network-banner');
    expect(screen.getByText(/No internet connection/)).toBeTruthy();
    expect(screen.getByText(/check your Wi-Fi or mobile data/)).toBeTruthy();
    expect(StyleSheet.flatten(el.props.style).backgroundColor).toBe(tones.warning.surface);
    expect(el.props.accessibilityRole).toBe('alert');
    expect(el.props.accessibilityLiveRegion).toBe('polite');
  });

  it('is fully visible the moment it mounts — never faded in', () => {
    // An Animated fade never reached a view mounted after its screen's first
    // render on this RN setup: residents saw an empty band, not the message.
    render(<OfflineBanner />);
    expect(StyleSheet.flatten(screen.getByTestId('network-banner').props.style).opacity ?? 1).toBe(
      1,
    );
  });

  it('clears the status bar on an edge-to-edge screen', () => {
    const metrics = {
      frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 47, left: 0, right: 0, bottom: 34 },
    };
    render(
      <SafeAreaProvider initialMetrics={metrics}>
        <OfflineBanner />
      </SafeAreaProvider>,
    );
    const style = StyleSheet.flatten(screen.getByTestId('network-banner').props.style);
    expect(style.paddingTop).toBeGreaterThan(47);
  });
});

describe('Skeleton', () => {
  beforeEach(() => resetReducedMotionCacheForTests());
  afterEach(() => jest.restoreAllMocks());

  it('is hidden from screen readers', async () => {
    render(<Skeleton testID="s" width={120} height={16} />);
    await act(async () => undefined); // let the reduce-motion answer land
    const el = screen.getByTestId('s', { includeHiddenElements: true });
    expect(el.props.accessibilityElementsHidden).toBe(true);
    expect(el.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('does not pulse when the reader asked the OS to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const loop = jest.spyOn(Animated, 'loop');
    render(<Skeleton width={120} height={16} />);
    await act(async () => undefined);
    expect(loop).not.toHaveBeenCalled();
  });
});

it('the skeleton pulses once the OS confirms motion is fine', async () => {
  resetReducedMotionCacheForTests();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const loop = jest.spyOn(Animated, 'loop');
  render(<Skeleton width={120} height={16} />);
  await act(async () => undefined);
  expect(loop).toHaveBeenCalled();
  jest.restoreAllMocks();
});
