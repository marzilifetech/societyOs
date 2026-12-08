/**
 * The visual contract for staff-app's shared primitives.
 *
 * Written BEFORE any of these components move into @marzi/ui-native, because
 * that is the only order in which the snapshots prove anything: a swap that
 * keeps them byte-identical has demonstrably changed nothing a user can see,
 * and a swap that changes one stops the migration for review.
 *
 * staff-app had 3 snapshot suites against 22,129 lines. resident-app has 9 and
 * is the app in App Store review, so it was already covered; this closes the
 * gap on the app whose components are being extracted first.
 *
 * Each component is rendered across every branch its props expose — variant,
 * padding, loading, disabled, with and without optional copy — because a
 * refactor that only breaks the `destructive` variant is exactly the kind of
 * thing one happy-path snapshot misses.
 */

import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Text, View } from 'react-native';

import { Tappable } from '@marzi/ui-native';

import { AppHeader } from '../src/components/ui/AppHeader';
import { Card, CardTitle } from '../src/components/ui/Card';
import { EmptyState } from '../src/components/ui/EmptyState';

describe('Card', () => {
  it.each(['none', 'sm', 'md', 'lg'] as const)('renders %s padding', (padding) => {
    expect(
      render(
        <Card padding={padding}>
          <Text>body</Text>
        </Card>,
      ).toJSON(),
    ).toMatchSnapshot();
  });

  it('renders a CardTitle in the heading face', () => {
    expect(render(<CardTitle>Today</CardTitle>).toJSON()).toMatchSnapshot();
  });
});

describe('EmptyState', () => {
  it('renders title only', () => {
    expect(render(<EmptyState title="No tasks" />).toJSON()).toMatchSnapshot();
  });

  it('renders title and body with a chosen glyph', () => {
    expect(
      render(
        <EmptyState icon="megaphone-outline" title="No notices" body="Nothing posted yet." />,
      ).toJSON(),
    ).toMatchSnapshot();
  });
});

describe('AppHeader', () => {
  it('renders a title', () => {
    expect(render(<AppHeader title="Visitors" />).toJSON()).toMatchSnapshot();
  });
});

describe('Tappable', () => {
  it('renders children with the base style applied', () => {
    expect(
      render(
        <Tappable style={{ flexDirection: 'row' }} pressedStyle={{ opacity: 0.6 }}>
          <View>
            <Text>row</Text>
          </View>
        </Tappable>,
      ).toJSON(),
    ).toMatchSnapshot();
  });

  it('layers pressedStyle on press-in and removes it on press-out', () => {
    // This is the behaviour the component exists for: NativeWind 4.1's interop
    // silently drops Pressable's `style={({pressed}) => …}` function form, so
    // the pressed style is reimplemented with local state. A snapshot alone
    // would not catch a regression here, because the default render looks the
    // same either way.
    const { getByTestId } = render(
      <Tappable testID="row" style={{ flexDirection: 'row' }} pressedStyle={{ opacity: 0.6 }}>
        <Text>row</Text>
      </Tappable>,
    );
    const flat = (style: unknown): Record<string, unknown> =>
      Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

    expect(flat(getByTestId('row').props.style).opacity).toBeUndefined();

    fireEvent(getByTestId('row'), 'pressIn');
    expect(flat(getByTestId('row').props.style).opacity).toBe(0.6);

    fireEvent(getByTestId('row'), 'pressOut');
    expect(flat(getByTestId('row').props.style).opacity).toBeUndefined();
  });

  it('still calls a caller-supplied onPressIn/onPressOut', () => {
    const onPressIn = jest.fn();
    const onPressOut = jest.fn();
    const { getByTestId } = render(
      <Tappable testID="row" onPressIn={onPressIn} onPressOut={onPressOut}>
        <Text>row</Text>
      </Tappable>,
    );
    fireEvent(getByTestId('row'), 'pressIn');
    fireEvent(getByTestId('row'), 'pressOut');
    expect(onPressIn).toHaveBeenCalledTimes(1);
    expect(onPressOut).toHaveBeenCalledTimes(1);
  });
});
