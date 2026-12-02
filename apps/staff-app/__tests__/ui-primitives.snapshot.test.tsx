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

import { AppHeader } from '../src/components/ui/AppHeader';
import { Button } from '../src/components/ui/Button';
import { Card, CardTitle } from '../src/components/ui/Card';
import { EmptyState } from '../src/components/ui/EmptyState';
import { FilterChips } from '../src/components/ui/FilterChips';
import { Skeleton, SkeletonCard, SkeletonRow } from '../src/components/ui/Skeleton';
import { StatusChip } from '../src/components/ui/StatusChip';
import { Tappable } from '../src/components/ui/Tappable';
import { TASK_STATUS_TONES } from '../src/lib/status-theme';

const noop = (): void => undefined;

describe('Button', () => {
  it.each(['primary', 'secondary', 'destructive'] as const)('renders the %s variant', (variant) => {
    expect(
      render(<Button label="Confirm" onPress={noop} variant={variant} />).toJSON(),
    ).toMatchSnapshot();
  });

  it('renders a spinner in place of the label while loading', () => {
    // The spinner colour differs per variant (berry on secondary, white
    // elsewhere), which is the detail a careless extraction drops.
    expect(render(<Button label="Confirm" onPress={noop} loading />).toJSON()).toMatchSnapshot();
    expect(
      render(<Button label="Confirm" onPress={noop} variant="secondary" loading />).toJSON(),
    ).toMatchSnapshot();
  });

  it('renders disabled at half opacity', () => {
    expect(render(<Button label="Confirm" onPress={noop} disabled />).toJSON()).toMatchSnapshot();
  });

  it('keeps its accessible name equal to the label', () => {
    const { getByRole } = render(<Button label="Approve entry" onPress={noop} />);
    expect(getByRole('button').props.accessibilityLabel).toBe('Approve entry');
  });
});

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

describe('StatusChip', () => {
  it.each(Object.keys(TASK_STATUS_TONES) as Array<keyof typeof TASK_STATUS_TONES>)(
    'renders the %s tone',
    (status) => {
      expect(render(<StatusChip tone={TASK_STATUS_TONES[status]} />).toJSON()).toMatchSnapshot();
    },
  );

  it('prefers an explicit label over the tone default, for i18n screens', () => {
    const { getByText } = render(
      <StatusChip tone={TASK_STATUS_TONES.PENDING} label="प्रतीक्षारत" />,
    );
    expect(getByText('प्रतीक्षारत')).toBeTruthy();
  });
});

describe('FilterChips', () => {
  const options = [
    { id: 'all', label: 'All' },
    { id: 'open', label: 'Open' },
    { id: 'done', label: 'Done' },
  ] as const;

  it('renders with the middle option active', () => {
    expect(
      render(<FilterChips options={options} selected="open" onSelect={noop} />).toJSON(),
    ).toMatchSnapshot();
  });
});

describe('Skeleton', () => {
  // Renderable in a test only since __mocks__/react-native-css-interop.js grew
  // a useColorScheme stub. Before that, the component two separate NativeWind
  // crashes were traced to had no coverage at all.
  it('renders at a given size', () => {
    expect(render(<Skeleton style={{ width: 120, height: 16 }} />).toJSON()).toMatchSnapshot();
  });

  it('renders the full-width card placeholder', () => {
    expect(render(<SkeletonCard />).toJSON()).toMatchSnapshot();
  });

  it('renders the three-tile stat row', () => {
    expect(render(<SkeletonRow />).toJSON()).toMatchSnapshot();
  });

  it('animates a plain Animated.View and never the className interop', () => {
    // The whole reason this component exists. `animate-pulse` through
    // NativeWind hands an animated style to the interop's function component
    // `View`, which Animated refuses — and because skeletons render in the
    // LOADING state, that took down Home and the inbox on cold start. So the
    // opacity must arrive as a plain style and there must be no className.
    const tree = render(<Skeleton style={{ height: 20 }} />).toJSON() as {
      props: Record<string, unknown>;
    };
    expect(tree.props.className).toBeUndefined();
    const flat = Object.assign({}, ...[tree.props.style].flat(Infinity).filter(Boolean));
    expect(flat.opacity).toBeDefined();
    expect(tree.props.accessibilityElementsHidden).toBe(true);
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
