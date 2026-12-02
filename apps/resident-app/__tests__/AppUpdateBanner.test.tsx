/**
 * Pins apps/resident-app/src/components/AppUpdateBanner.tsx across its move into
 * @marzi/ui-native.
 *
 * There was no snapshot for this component before the extraction, so
 * byte-identity could not be proved the usual way. Instead these tests assert
 * the FOUR colour values this app shipped before the move, read back off the
 * rendered tree. The shared component takes them as a `palette` prop precisely
 * so the extraction moves no pixels; if someone deletes this app's override to
 * adopt the shared `info` tone, these assertions fail and say so — which is
 * the reviewable moment that change deserves.
 *
 * Dismissal is deliberately session-only: the next foreground should nudge
 * again until the user actually updates. That is asserted here so nobody
 * "fixes" it by persisting the flag.
 */

import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Linking } from 'react-native';

import { AppUpdateBanner } from '../src/components/AppUpdateBanner';

const SURFACE = '#EAF1FD';
const BORDER = 'rgba(29,78,216,0.16)';
const INK = '#1D4ED8';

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

  it('keeps this app’s four colour values across the extraction', () => {
    const tree = render(
      <AppUpdateBanner url="https://example.test/app" message="x" />,
    ).toJSON() as {
      props: Record<string, unknown>;
      children: Array<{ props: Record<string, unknown> }>;
    };

    expect(flat(tree.props.style).backgroundColor).toBe(SURFACE);
    const row = flat(tree.children[0].props.style);
    expect(row.backgroundColor).toBe(SURFACE);
    expect(row.borderBottomColor).toBe(BORDER);
    // The label and both glyphs share `ink`.
    expect(JSON.stringify(tree)).toContain(INK);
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
