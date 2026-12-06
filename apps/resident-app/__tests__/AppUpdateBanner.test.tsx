/**
 * The resident app's update gate: apps/resident-app/src/components/AppUpdateGate.tsx,
 * the shared ui-native gate fed by this app's update policy.
 *
 * The "new version" banner used to be drawn by a shim that kept this app's
 * old hard-coded blue. It now takes the design system's info tone — an
 * approved visual change (see the snapshot commit). These tests pin the
 * gate's three outcomes and the banner's behaviour.
 *
 * What would make these fail: a failed policy fetch blocking the app; an
 * "immediate" policy that still lets the app through; the banner back on a
 * colour that is not a token; a store link that crashes the shell when it
 * cannot open; a dismissal written to storage, so the nudge never returns.
 */

jest.mock('../src/hooks/useAppUpdate', () => ({ useAppUpdate: jest.fn() }));

import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Linking, Text } from 'react-native';

import { tones } from '@marzi/tokens/native';

import { AppUpdateGate } from '../src/components/AppUpdateGate';
import { useAppUpdate } from '../src/hooks/useAppUpdate';

const mockPolicy = useAppUpdate as jest.Mock;

function policy(level: 'none' | 'flexible' | 'immediate', message: string | null = 'x') {
  return { level, updateUrl: 'https://example.test/app', updateMessage: message };
}

function renderGate() {
  return render(
    <AppUpdateGate>
      <Text>The app</Text>
    </AppUpdateGate>,
  );
}

describe('AppUpdateGate', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  it('shows the app alone while the policy is unknown — a failed fetch never blocks', () => {
    mockPolicy.mockReturnValue(null);
    const { getByText, queryByLabelText } = renderGate();
    expect(getByText('The app')).toBeTruthy();
    expect(queryByLabelText(/tap to update/i)).toBeNull();
  });

  it('asks for this app’s policy', () => {
    mockPolicy.mockReturnValue(null);
    renderGate();
    expect(mockPolicy).toHaveBeenCalledWith('resident');
  });

  it('replaces the app with the update screen when the update is required', () => {
    mockPolicy.mockReturnValue(policy('immediate', null));
    const { getByText, queryByText } = renderGate();
    expect(queryByText('The app')).toBeNull();
    expect(getByText('Please update the app')).toBeTruthy();
  });
});

describe('the update banner', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  it('sits above the app with the server message', () => {
    mockPolicy.mockReturnValue(policy('flexible', 'Version 2 is out'));
    const { getByText } = renderGate();
    expect(getByText('Version 2 is out')).toBeTruthy();
    expect(getByText('The app')).toBeTruthy();
  });

  it('falls back to default copy when the server sends none', () => {
    mockPolicy.mockReturnValue(policy('flexible', null));
    const { getByText } = renderGate();
    expect(getByText(/newer version is ready/i)).toBeTruthy();
  });

  it('is drawn in the design system’s info tone', () => {
    mockPolicy.mockReturnValue(policy('flexible'));
    const json = JSON.stringify(renderGate().toJSON());
    expect(json).toContain(tones.info.surface);
    expect(json).toContain(tones.info.border);
    expect(json).toContain(tones.info.ink);
    // The old shim's own surface and border are gone (its ink equalled the tone's).
    expect(json).not.toContain('#EAF1FD');
    expect(json).not.toContain('rgba(29,78,216,0.16)');
  });

  it('opens the store when tapped, and survives a store link that will not open', () => {
    mockPolicy.mockReturnValue(policy('flexible'));
    const { getByLabelText } = renderGate();
    fireEvent.press(getByLabelText(/tap to update/i));
    expect(Linking.openURL).toHaveBeenCalledWith('https://example.test/app');

    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    expect(() => fireEvent.press(getByLabelText(/tap to update/i))).not.toThrow();
  });

  it('hides for this session when dismissed, and does not persist it', () => {
    mockPolicy.mockReturnValue(policy('flexible'));
    const first = renderGate();
    fireEvent.press(first.getByLabelText(/dismiss update notice/i));
    expect(first.queryByLabelText(/tap to update/i)).toBeNull();
    expect(first.getByText('The app')).toBeTruthy();

    // A fresh mount is a fresh session: the nudge comes back.
    expect(renderGate().getByLabelText(/tap to update/i)).toBeTruthy();
  });

  it('renders a snapshot', () => {
    mockPolicy.mockReturnValue(policy('flexible', 'Update available'));
    expect(renderGate().toJSON()).toMatchSnapshot();
  });
});
