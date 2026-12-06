/**
 * Screen layout: the maroon hero, the page header and the screen frame. The
 * frame keeps content above the keyboard on edge-to-edge Android, where the
 * window no longer resizes — the bug that hid the OTP boxes and the Verify
 * button — and leaves room for a sticky footer above the home indicator.
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import { RefreshControl, ScrollView, StyleSheet, Text as RNText } from 'react-native';

import type { ComponentContract, HeroProps, ScreenHeaderProps } from '@marzi/ui-core';

import { Hero } from './Hero';
import { Screen } from './Screen';
import { ScreenHeader } from './ScreenHeader';

let mockKeyboard = 0;
jest.mock('./useKeyboardHeight', () => ({ useKeyboardHeight: () => mockKeyboard }));
// Answer synchronously; the async OS query is covered in states.test.tsx.
jest.mock('./useReducedMotion', () => ({ useReducedMotion: () => false }));

const contracts: [ComponentContract<HeroProps>, ComponentContract<ScreenHeaderProps>] = [
  Hero,
  ScreenHeader,
];
void contracts;

describe('Hero', () => {
  it('announces its title, names the back button and reads the step', () => {
    const onBack = jest.fn();
    render(
      <Hero
        title="Enter your phone number"
        subtitle="We'll send a code"
        step={{ current: 2, total: 3 }}
        onBack={onBack}
      />,
    );
    expect(screen.getByRole('header', { name: 'Enter your phone number' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(onBack).toHaveBeenCalled();
    expect(screen.getByLabelText('Step 2 of 3')).toBeTruthy();
  });

  it('drops the subtitle while compact (keyboard open), keeping the instruction', () => {
    render(<Hero title="Verify your number" subtitle="Enter the code" compact />);
    expect(screen.getByText('Verify your number')).toBeTruthy();
    expect(screen.queryByText('Enter the code')).toBeNull();
  });

  it('draws the brand gradient by default', () => {
    render(<Hero testID="h" title="Hi" />);
    expect(screen.getByTestId('h-gradient', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('ScreenHeader', () => {
  it('has a header title, a named back button and room for actions', () => {
    const onBack = jest.fn();
    render(<ScreenHeader title="Notices" onBack={onBack} actions={<RNText>ACT</RNText>} />);
    expect(screen.getByRole('header', { name: 'Notices' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(onBack).toHaveBeenCalled();
    expect(screen.getByText('ACT')).toBeTruthy();
  });

  // A tab's large header has no back button and usually no actions; it drew
  // their empty 48pt row anyway, a blank band above every tab's title.
  it('a large header with nothing beside the title draws no empty bar above it', () => {
    render(<ScreenHeader variant="large" title="Events" />);
    expect(screen.getByRole('header', { name: 'Events' })).toBeTruthy();
    expect(screen.queryByTestId('screen-header-bar')).toBeNull();
  });

  it('a large header keeps the bar when there is a back button', () => {
    render(<ScreenHeader variant="large" title="Events" onBack={jest.fn()} />);
    expect(screen.getByTestId('screen-header-bar')).toBeTruthy();
  });

  // The compact header dropped its subtitle: "Book a doctor appointment" under
  // "Medical" vanished when that screen moved to this header.
  it('a compact header shows its subtitle under the title', () => {
    render(
      <ScreenHeader title="Medical" subtitle="Book a doctor appointment" onBack={jest.fn()} />,
    );
    expect(screen.getByRole('header', { name: 'Medical' })).toBeTruthy();
    expect(screen.getByText('Book a doctor appointment')).toBeTruthy();
  });
});

describe('Screen', () => {
  afterEach(() => {
    mockKeyboard = 0;
  });

  it('scrolls its content and offers pull-to-refresh when given onRefresh', () => {
    render(
      <Screen onRefresh={jest.fn()} refreshing={false}>
        <RNText>BODY</RNText>
      </Screen>,
    );
    expect(screen.getByText('BODY')).toBeTruthy();
    const scroll = screen.UNSAFE_getByType(ScrollView);
    expect(scroll.props.refreshControl.type).toBe(RefreshControl);
  });

  it('on Android, leaves room for the keyboard so the form scrolls above it', () => {
    const { Platform } = jest.requireActual('react-native');
    const original = Platform.OS;
    Platform.OS = 'android';
    try {
      mockKeyboard = 320;
      render(
        <Screen>
          <RNText>BODY</RNText>
        </Screen>,
      );
      const scroll = screen.UNSAFE_getByType(ScrollView);
      const pad = StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom as number;
      expect(pad).toBeGreaterThanOrEqual(320);
    } finally {
      Platform.OS = original;
    }
  });

  // A screen that brings its own list (scroll={false}) owns its end room. The
  // frame padded the list's box instead, which clipped the list a band short
  // of the tab bar on both Events tabs.
  it('does not pad the bottom of a screen that brings its own list', () => {
    render(
      <Screen scroll={false} padded={false}>
        <RNText>LIST</RNText>
      </Screen>,
    );
    const box = screen.getByText('LIST').parent?.parent;
    expect(StyleSheet.flatten(box?.props.style).paddingBottom ?? 0).toBe(0);
  });

  it('renders a sticky footer outside the scroll area', () => {
    render(
      <Screen footer={<RNText>FOOTER</RNText>}>
        <RNText>BODY</RNText>
      </Screen>,
    );
    expect(screen.getByText('FOOTER')).toBeTruthy();
  });
});
