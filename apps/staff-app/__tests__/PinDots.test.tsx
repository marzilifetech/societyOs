/**
 * The PIN progress dots, drawn on the maroon band of the lock and PIN-setup
 * screens.
 *
 * What would make these fail: a filled dot that looks like an empty one; a
 * wrong-PIN state that looks like a full PIN; colours that are not tokens.
 */
import { render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { palette, tones } from '@marzi/tokens/native';

import { PinDots } from '../src/components/ui/PinDots';

function dots(filled: number, error = false) {
  const tree = render(<PinDots length={4} filled={filled} error={error} />);
  const row = tree.getByLabelText(`${filled} of 4 digits entered`);
  return row.children.map(
    (d) =>
      StyleSheet.flatten((d as unknown as { props: { style: unknown } }).props.style) as Record<
        string,
        unknown
      >,
  );
}

it('fills the digits typed so far and leaves the rest open', () => {
  const [first, second, third] = dots(2);
  expect(first.backgroundColor).toBe(palette['primary-foreground']);
  expect(second.backgroundColor).toBe(palette['primary-foreground']);
  expect(third.backgroundColor).toBeUndefined();
  expect(third.borderColor).toBe(palette['primary-band-foreground']);
});

it('turns every dot to the danger tone on a wrong PIN', () => {
  for (const d of dots(4, true)) {
    expect(d.borderColor).toBe(tones.danger.border);
  }
});
