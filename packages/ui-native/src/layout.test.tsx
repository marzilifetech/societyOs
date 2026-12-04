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

  it('renders a sticky footer outside the scroll area', () => {
    render(
      <Screen footer={<RNText>FOOTER</RNText>}>
        <RNText>BODY</RNText>
      </Screen>,
    );
    expect(screen.getByText('FOOTER')).toBeTruthy();
  });
});
