/**
 * `Text`: a drop-in for React Native's Text that carries the design system.
 *
 * Raw <Text> (1,288 in resident, 647 in staff) set no font family, so the
 * apps rendered in the system face, and React 19 has no defaultProps for
 * function components — a global default font is impossible. Swapping the
 * import for this component is how every string becomes Bricolage, with the
 * right file per weight and a per-role cap on OS font scaling.
 */

import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes } from '@marzi/tokens/native';

import { Text } from './Text';
import { TokensProvider } from './useTokens';

function styleOf(testID: string) {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style);
}

describe('Text', () => {
  it('changes nothing without a provider: no family forced, the caller’s style kept', () => {
    render(
      <Text testID="t" style={{ fontWeight: '700', fontSize: 15 }}>
        Hello
      </Text>,
    );
    expect(styleOf('t')).toEqual(expect.objectContaining({ fontWeight: '700', fontSize: 15 }));
    expect(styleOf('t').fontFamily).toBeUndefined();
  });

  it('uses the Bricolage file for the weight once fonts are loaded, without faux bold', () => {
    render(
      <TokensProvider fontsReady>
        <Text testID="t" style={{ fontWeight: '700' }}>
          Hello
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t').fontFamily).toBe('BricolageGrotesque_700Bold');
    // The file is already bold; a bold weight on top double-bolds on Android.
    expect(styleOf('t').fontWeight).toBe('normal');
  });

  it('keeps the system face, with the real weight, until the fonts have loaded', () => {
    render(
      <TokensProvider fontsReady={false}>
        <Text testID="t" variant="title2">
          Hello
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t').fontFamily).toBeUndefined();
    expect(styleOf('t').fontWeight).toBe('700');
  });

  it('sizes a role from the active scale, so senior mode makes it bigger', () => {
    render(
      <>
        <TokensProvider scale="default" fontsReady>
          <Text testID="d" variant="body">
            a
          </Text>
        </TokensProvider>
        <TokensProvider scale="senior" fontsReady>
          <Text testID="s" variant="body">
            a
          </Text>
        </TokensProvider>
      </>,
    );
    expect(styleOf('s').fontSize).toBeGreaterThan(styleOf('d').fontSize as number);
    expect(styleOf('d').lineHeight).toBe(Math.round((styleOf('d').fontSize as number) * 1.5));
  });

  it('caps OS font scaling per role, and everything else at 2×', () => {
    render(
      <>
        <Text testID="display" variant="display">
          Big
        </Text>
        <Text testID="plain">Plain</Text>
      </>,
    );
    expect(screen.getByTestId('display').props.maxFontSizeMultiplier).toBe(1.4);
    expect(screen.getByTestId('plain').props.maxFontSizeMultiplier).toBe(2);
  });

  it('colours by tone from the active palette', () => {
    render(
      <TokensProvider scheme="dark">
        <Text testID="t" variant="body" tone="muted">
          a
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t').color).toBe(palettes.dark['muted-foreground']);
  });

  it('uses the system face, with taller lines, for Indic scripts', () => {
    render(
      <TokensProvider fontsReady language="hi">
        <Text testID="t" variant="body">
          नमस्ते
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t').fontFamily).toBeUndefined();
    expect(styleOf('t').lineHeight).toBe(
      Math.round((styleOf('t').fontSize as number) * 1.5 * 1.15),
    );
  });

  // In both apps `font-bold` & co. set the FAMILY (a Bricolage file) as well
  // as the weight. A default Regular face laid over the class would turn every
  // bold label in an unmigrated screen back to regular.
  it('leaves the face to a NativeWind font class', () => {
    render(
      <TokensProvider fontsReady>
        <Text testID="t" className="font-bold text-gray-900">
          Hello
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t')?.fontFamily).toBeUndefined();
    expect(styleOf('t')?.fontWeight).toBeUndefined();
  });

  it('gives Bricolage Regular to text whose classes set no font', () => {
    render(
      <TokensProvider fontsReady>
        <Text testID="t" className="text-gray-500">
          Hello
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t').fontFamily).toBe('BricolageGrotesque_400Regular');
  });

  it('respects an explicit fontFamily (icon fonts, monospace)', () => {
    render(
      <TokensProvider fontsReady>
        <Text testID="t" style={{ fontFamily: 'Menlo' }}>
          a
        </Text>
      </TokensProvider>,
    );
    expect(styleOf('t').fontFamily).toBe('Menlo');
  });
});
