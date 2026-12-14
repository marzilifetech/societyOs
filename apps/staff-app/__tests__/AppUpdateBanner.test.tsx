/**
 * The staff app's "new version" strip, as its update gate draws it
 * (src/components/AppUpdateGate.tsx, with a recommended-update policy).
 *
 * It used to pass this app's own blues (#DBEAFE / #93C5FD / #1E3A8A) into
 * the shared component. It now takes the design system's info tone — an
 * approved visual change (see the snapshot commit) — and its row and dismiss
 * are full touch targets.
 *
 * Dismissal is deliberately session-only: the next foreground should nudge
 * again until the user actually updates. That is asserted here so nobody
 * "fixes" it by persisting the flag.
 *
 * What would make these fail: the old blues back; the strip below the
 * network banner; a store link that crashes the shell; a persisted dismissal.
 */

jest.mock('../src/hooks/useAppUpdate', () => ({ useAppUpdate: jest.fn() }));

// The build's distribution channel (app.config.ts → extra.distribution): a
// plain copy of the module, so a test can set DISTRIBUTION (see setChannel).
jest.mock('../src/lib/features', () => ({ ...jest.requireActual('../src/lib/features') }));

import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Linking, Text as RNText } from 'react-native';

import { tones } from '@marzi/tokens/native';

import { AppUpdateGate } from '../src/components/AppUpdateGate';
import { useAppUpdate } from '../src/hooks/useAppUpdate';
import { STAFF_APP_DOWNLOAD_URL } from '../src/lib/features';

const mockPolicy = useAppUpdate as jest.Mock;

function setChannel(channel: 'apk' | 'play') {
  jest.requireMock<{ DISTRIBUTION: string }>('../src/lib/features').DISTRIBUTION = channel;
}

function AppUpdateBanner({ url, message }: { url: string; message: string | null }) {
  mockPolicy.mockReturnValue({ level: 'flexible', updateUrl: url, updateMessage: message });
  return <AppUpdateGate>{null}</AppUpdateGate>;
}

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe('AppUpdateBanner', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  it('renders the server message', () => {
    const { getByText } = render(
      <AppUpdateBanner url="https://example.test/app" message="Version 2 is out" />,
    );
    expect(getByText('Version 2 is out')).toBeTruthy();
  });

  it('falls back to default copy when the server sends none', () => {
    const { getByText } = render(<AppUpdateBanner url="https://example.test/app" message={null} />);
    expect(getByText(/newer version is ready/i)).toBeTruthy();
  });

  it('is drawn in the design system’s info tone, not this app’s old blues', () => {
    const json = JSON.stringify(
      render(<AppUpdateBanner url="https://example.test/app" message="x" />).toJSON(),
    );
    expect(json).toContain(tones.info.surface);
    expect(json).toContain(tones.info.border);
    expect(json).toContain(tones.info.ink);
    // The retired values must be named to prove they are gone.
    // eslint-disable-next-line no-restricted-syntax -- asserting their absence
    for (const old of ['#DBEAFE', '#93C5FD', '#1E3A8A']) expect(json).not.toContain(old);
  });

  it('sits above the network banner, so the more critical fix is seen first', () => {
    const tree = render(
      <AppUpdateBanner url="https://example.test/app" message="x" />,
    ).toJSON() as { props: Record<string, unknown> };
    // 8500 vs the navigator's 8000.
    expect(flat(tree.props.style).zIndex).toBe(8500);
  });

  it('opens the store URL when the row is tapped', () => {
    const { getByLabelText } = render(
      <AppUpdateBanner url="https://example.test/app" message="x" />,
    );
    fireEvent.press(getByLabelText(/tap to update/i));
    expect(Linking.openURL).toHaveBeenCalledWith('https://example.test/app');
  });

  it('swallows a failed openURL rather than crashing the shell', () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const { getByLabelText } = render(<AppUpdateBanner url="not-a-url" message="x" />);
    expect(() => fireEvent.press(getByLabelText(/tap to update/i))).not.toThrow();
  });

  it('hides for this session when dismissed, and does not persist it', () => {
    const { getByLabelText, toJSON } = render(
      <AppUpdateBanner url="https://example.test/app" message="x" />,
    );
    fireEvent.press(getByLabelText(/dismiss update notice/i));
    expect(toJSON()).toBeNull();

    // A fresh mount is a fresh session: the nudge comes back. Dismissal is
    // intentionally NOT written to storage.
    expect(
      render(<AppUpdateBanner url="https://example.test/app" message="x" />).toJSON(),
    ).not.toBeNull();
  });

  it('renders a snapshot', () => {
    expect(
      render(
        <AppUpdateBanner url="https://example.test/app" message="Update available" />,
      ).toJSON(),
    ).toMatchSnapshot();
  });
});

describe('the update gate', () => {
  const gate = () =>
    render(
      <AppUpdateGate>
        <RNText>The app</RNText>
      </AppUpdateGate>,
    );

  it('shows the app alone while the policy is unknown — a failed fetch never blocks', () => {
    mockPolicy.mockReturnValue(null);
    expect(gate().getByText('The app')).toBeTruthy();
  });

  it('asks for the staff policy', () => {
    mockPolicy.mockReturnValue(null);
    gate();
    expect(mockPolicy).toHaveBeenCalledWith('staff');
  });

  it('replaces the app with the shared update screen when an update is required', () => {
    mockPolicy.mockReturnValue({
      level: 'immediate',
      updateUrl: 'https://example.test/app',
      updateMessage: null,
    });
    const { getByText, queryByText, getByRole } = gate();
    expect(queryByText('The app')).toBeNull();
    expect(getByText('Please update the app')).toBeTruthy();
    expect(getByRole('button', { name: /^Update .+ now$/ })).toBeTruthy();
  });
});

/**
 * Which store "Update" opens. A phone that installed the direct APK cannot
 * take an update from Play (different signing key), so the APK build always
 * sends it to the download page; the Play build follows the server's policy
 * URL. What would make these fail: an APK phone sent to Play, where the
 * update can never install; a Play phone sent to the APK page.
 */
describe('the update link follows the channel', () => {
  const PLAY = 'https://play.google.com/store/apps/details?id=com.marzi.staff';

  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Linking, 'openURL').mockClear().mockResolvedValue(true);
  });
  afterEach(() => setChannel('play'));

  it('on the play channel, Update opens the policy url', () => {
    setChannel('play');
    const { getByLabelText } = render(<AppUpdateBanner url={PLAY} message="x" />);
    fireEvent.press(getByLabelText(/tap to update/i));
    expect(Linking.openURL).toHaveBeenCalledWith(PLAY);
  });

  it('on the apk channel, Update opens the download page, not the Play url', () => {
    setChannel('apk');
    const { getByLabelText } = render(<AppUpdateBanner url={PLAY} message="x" />);
    fireEvent.press(getByLabelText(/tap to update/i));
    expect(Linking.openURL).toHaveBeenCalledWith(STAFF_APP_DOWNLOAD_URL);
    expect(Linking.openURL).not.toHaveBeenCalledWith(PLAY);
  });

  it('on the apk channel, the required-update button opens the download page too', () => {
    setChannel('apk');
    mockPolicy.mockReturnValue({ level: 'immediate', updateUrl: PLAY, updateMessage: null });
    const { getByRole } = render(
      <AppUpdateGate>
        <RNText>The app</RNText>
      </AppUpdateGate>,
    );
    fireEvent.press(getByRole('button', { name: /^Update .+ now$/ }));
    expect(Linking.openURL).toHaveBeenCalledWith(STAFF_APP_DOWNLOAD_URL);
  });
});
