/**
 * Button and Card — the two components that existed four times each, with four
 * different prop shapes. One contract now, checked at compile time.
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes, shadows, tones } from '@marzi/tokens/native';
import type { ButtonProps, CardProps, ComponentContract } from '@marzi/ui-core';

import { Button } from './Button';
import { Card } from './Card';
import { TokensProvider } from './useTokens';

// Compile-time conformance: drift from the shared contract fails the build.
const _button: ComponentContract<ButtonProps> = Button;
const _card: ComponentContract<CardProps> = Card;
void _button;
void _card;

const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('Button', () => {
  it('is a maroon pill with a white label by default, and presses', () => {
    const onPress = jest.fn();
    render(
      <Button testID="b" onPress={onPress}>
        Get OTP
      </Button>,
    );
    expect(styleOf('b').backgroundColor).toBe(palettes.light.primary);
    expect(styleOf('b').borderRadius).toBe(9999);
    fireEvent.press(screen.getByRole('button', { name: 'Get OTP' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is never shorter than the touch target, and taller in senior mode', () => {
    render(
      <>
        <Button testID="d" size="sm" onPress={jest.fn()}>
          a
        </Button>
        <TokensProvider scale="senior">
          <Button testID="s" size="sm" onPress={jest.fn()}>
            a
          </Button>
        </TokensProvider>
      </>,
    );
    expect(styleOf('d').minHeight).toBeGreaterThanOrEqual(48);
    expect(styleOf('s').minHeight).toBeGreaterThanOrEqual(56);
  });

  it('uses the light pill with a maroon label on a maroon band (inverse)', () => {
    render(
      <Button testID="b" tone="inverse" onPress={jest.fn()}>
        Join
      </Button>,
    );
    expect(styleOf('b').backgroundColor).toBe(palettes.light.background);
    expect(StyleSheet.flatten(screen.getByText('Join').props.style).color).toBe(
      palettes.light.primary,
    );
  });

  it('writes a maroon label in primary-ink, which stays readable in dark mode', () => {
    render(
      <TokensProvider scheme="dark">
        {(['outline', 'ghost', 'inverse'] as const).map((tone) => (
          <Button key={tone} tone={tone} onPress={jest.fn()}>
            {tone}
          </Button>
        ))}
      </TokensProvider>,
    );
    for (const tone of ['outline', 'ghost', 'inverse']) {
      // The dark FILL sits near 3:1 on the canvas — a fill, never a label.
      const { color } = StyleSheet.flatten(screen.getByText(tone).props.style);
      expect(color).toBe(palettes.dark['primary-ink']);
      expect(color).not.toBe(palettes.dark.primary);
    }
  });

  it('while loading: busy, not pressable, and says so', () => {
    const onPress = jest.fn();
    render(
      <Button testID="b" loading onPress={onPress}>
        Verify
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Verify' });
    expect(btn.props.accessibilityState).toEqual(
      expect.objectContaining({ busy: true, disabled: true }),
    );
    fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('when disabled: not pressable, announced as disabled', () => {
    const onPress = jest.fn();
    render(
      <Button disabled onPress={onPress}>
        Send
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Send' });
    expect(btn.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('Card', () => {
  it('is a white rounded card with the website’s soft shadow', () => {
    render(<Card testID="c">x</Card>);
    expect(styleOf('c')).toEqual(
      expect.objectContaining({
        backgroundColor: palettes.light.card,
        borderColor: palettes.light['card-border'],
        borderRadius: 16,
        shadowOpacity: shadows.card.shadowOpacity,
      }),
    );
  });

  it('becomes a button, with a name, when it is pressable', () => {
    const onPress = jest.fn();
    render(
      <Card onPress={onPress} accessibilityLabel="Open notice">
        x
      </Card>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Open notice' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('takes a status tone’s surface when tinted', () => {
    render(
      <Card testID="c" variant="tinted" tint="warning">
        x
      </Card>,
    );
    expect(styleOf('c').backgroundColor).toBe(tones.warning.surface);
  });
});
