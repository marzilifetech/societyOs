/**
 * Sign-in text comes from the design system's text roles.
 *
 * Seniors run the phone at a large OS font size. A role caps how far each
 * kind of text may grow (a heading 1.4×, a button label 1.6×, body 2×), so
 * the screen still fits; ThemedText capped everything at 2×, which let the
 * hero heading and the OTP digits push the button off the screen.
 *
 * What would make these fail: any of these going back to ThemedText or to a
 * raw fontSize; the hero heading losing its header role.
 */
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { textRoles } from '@marzi/tokens/native';

import { AuthButton } from '../src/components/auth/AuthButton';
import { AuthHero } from '../src/components/auth/AuthHero';
import { AuthMessage } from '../src/components/auth/AuthMessage';
import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

function wrap(node: ReactElement) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemRoot fontsReady>{node}</DesignSystemRoot>
    </SafeAreaProvider>,
  );
}

it('the hero heading is a header that grows at most as far as a title may', () => {
  wrap(
    <AuthHero
      title="Enter your phone number"
      subtitle="We will send you a code."
      icon="call"
      step={{ current: 2, total: 3 }}
    />,
  );
  const heading = screen.getByRole('header', { name: 'Enter your phone number' });
  expect(heading.props.maxFontSizeMultiplier).toBe(textRoles.title1.maxFontSizeMultiplier);
  expect(screen.getByText('We will send you a code.').props.maxFontSizeMultiplier).toBe(
    textRoles.body.maxFontSizeMultiplier,
  );
  expect(screen.getByText('Step 2 of 3').props.maxFontSizeMultiplier).toBe(
    textRoles.caption.maxFontSizeMultiplier,
  );
});

it('the primary button label is a headline', () => {
  wrap(<AuthButton onPress={() => {}}>Get OTP</AuthButton>);
  expect(screen.getByText('Get OTP').props.maxFontSizeMultiplier).toBe(
    textRoles.headline.maxFontSizeMultiplier,
  );
});

it('a sign-in message is body text in its tone', () => {
  wrap(<AuthMessage tone="danger">That code is not right.</AuthMessage>);
  expect(screen.getByText('That code is not right.').props.maxFontSizeMultiplier).toBe(
    textRoles.body.maxFontSizeMultiplier,
  );
});
