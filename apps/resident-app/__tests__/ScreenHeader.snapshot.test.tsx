/**
 * Snapshot + behaviour tests for the resident kit's ScreenHeader, which now
 * draws ui-native's ScreenHeader and keeps only its own routing rules: back
 * goes through the router, and never shows on a tab root or with no history.
 *
 * What would make these fail: a back button on a tab root (it either did
 * nothing or yanked the resident out of the tab); a back button smaller than
 * the touch target; the title no longer announced as the screen's heading;
 * a subtitle dropped.
 */

import { render, fireEvent } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

jest.mock('../src/store/accessibility.store', () => ({
  useAccessibilityStore: (sel: any) =>
    sel({ seniorMode: false, toggleSeniorMode: jest.fn(), setSeniorMode: jest.fn() }),
}));

const mockBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
let mockSegments: string[] = ['complaints'];
jest.mock('expo-router', () => ({
  router: {
    back: () => mockBack(),
    canGoBack: () => mockCanGoBack(),
  },
  useSegments: () => mockSegments,
}));

import { ScreenHeader } from '../src/components/ui/ScreenHeader';

describe('ScreenHeader', () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockCanGoBack.mockReset();
    mockCanGoBack.mockReturnValue(true);
    mockSegments = ['complaints'];
  });

  it('renders title only (default)', () => {
    const tree = render(<ScreenHeader title="Medical SOS" />).toJSON();
    expect(tree).toMatchSnapshot();
  });

  it('renders title + subtitle', () => {
    const tree = render(<ScreenHeader title="Medical SOS" subtitle="Tap to send alert" />).toJSON();
    expect(tree).toMatchSnapshot();
  });

  it('renders without back button when onBack={null}', () => {
    const { queryByLabelText } = render(<ScreenHeader title="Home" onBack={null} />);
    expect(queryByLabelText('Go back')).toBeNull();
  });

  it('calls onBack when provided', () => {
    const onBack = jest.fn();
    const { getByLabelText } = render(<ScreenHeader title="X" onBack={onBack} />);
    fireEvent.press(getByLabelText('Go back'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('falls back to router.back when no onBack passed and history exists', () => {
    const { getByLabelText } = render(<ScreenHeader title="X" />);
    fireEvent.press(getByLabelText('Go back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('hides the back button when there is no history', () => {
    mockCanGoBack.mockReturnValue(false);
    const { queryByLabelText } = render(<ScreenHeader title="X" />);
    expect(queryByLabelText('Go back')).toBeNull();
  });

  it('never shows a back button on a tab root, even with history', () => {
    mockSegments = ['(tabs)', 'notices'];
    const { queryByLabelText } = render(<ScreenHeader title="Notices" />);
    expect(queryByLabelText('Go back')).toBeNull();
  });

  it('renders trailing element', () => {
    const { Text } = require('react-native');
    const { getByText } = render(<ScreenHeader title="X" trailing={<Text>BADGE</Text>} />);
    expect(getByText('BADGE')).toBeTruthy();
  });

  it('announces the title as the screen heading, with its subtitle', () => {
    const { getByRole, getByText } = render(
      <ScreenHeader title="Medical" subtitle="Book a doctor appointment" />,
    );
    expect(getByRole('header', { name: 'Medical' })).toBeTruthy();
    expect(getByText('Book a doctor appointment')).toBeTruthy();
  });

  it('gives the back button at least a full touch target', () => {
    const { getByLabelText } = render(<ScreenHeader title="X" />);
    const style = StyleSheet.flatten(getByLabelText('Go back').props.style);
    const width = Math.max(Number(style.width ?? 0), Number(style.minWidth ?? 0));
    const height = Math.max(Number(style.height ?? 0), Number(style.minHeight ?? 0));
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(48);
  });
});
