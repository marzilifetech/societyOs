/**
 * The building blocks screens compose: headings, icon buttons, links, section
 * bands, badges, status chips and list rows. Each asserts the property that
 * makes it usable for this audience — a role and a name for a screen reader,
 * a touch target that grows in senior mode, words rather than colour alone.
 */

import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes, tones } from '@marzi/tokens/native';
import type {
  BadgeProps,
  ComponentContract,
  HeadingProps,
  IconButtonProps,
  ListRowProps,
  SectionProps,
  StatusChipProps,
  TextLinkProps,
} from '@marzi/ui-core';

import { Badge, StatusChip } from './Badge';
import { Heading } from './Heading';
import { IconButton } from './IconButton';
import { ListRow } from './ListRow';
import { Section } from './Section';
import { TextLink } from './TextLink';
import { TokensProvider } from './useTokens';

const contracts: [
  ComponentContract<HeadingProps>,
  ComponentContract<IconButtonProps>,
  ComponentContract<TextLinkProps>,
  ComponentContract<SectionProps>,
  ComponentContract<BadgeProps>,
  ComponentContract<StatusChipProps>,
  ComponentContract<ListRowProps>,
] = [Heading, IconButton, TextLink, Section, Badge, StatusChip, ListRow];
void contracts;

const styleOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe('Heading', () => {
  it('is announced as a heading', () => {
    render(<Heading level={2}>Quick actions</Heading>);
    expect(screen.getByRole('header', { name: 'Quick actions' })).toBeTruthy();
  });

  it('draws the website’s maroon underline accent when asked', () => {
    render(
      <Heading level={2} underline testID="h">
        Events
      </Heading>,
    );
    expect(screen.getByTestId('h-underline')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('h-underline').props.style).backgroundColor).toBe(
      palettes.light.primary,
    );
  });
});

describe('IconButton', () => {
  it('is a named button at least the touch target in both scales', () => {
    const onPress = jest.fn();
    render(
      <>
        <IconButton testID="d" icon="close" accessibilityLabel="Close" onPress={onPress} />
        <TokensProvider scale="senior">
          <IconButton testID="s" icon="close" accessibilityLabel="Close too" onPress={onPress} />
        </TokensProvider>
      </>,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onPress).toHaveBeenCalled();
    expect(styleOf('d').minWidth).toBeGreaterThanOrEqual(48);
    expect(styleOf('d').minHeight).toBeGreaterThanOrEqual(48);
    expect(styleOf('s').minHeight).toBeGreaterThanOrEqual(56);
  });

  it.each(['light', 'dark'] as const)(
    'on a maroon band (inverse) is the ivory circle with a maroon glyph, as on the website (%s)',
    (scheme) => {
      const p = palettes[scheme];
      const { UNSAFE_getByProps } = render(
        <TokensProvider scheme={scheme}>
          <IconButton
            testID="inv"
            tone="inverse"
            icon="chevron-back"
            accessibilityLabel="Go back"
            onPress={jest.fn()}
          />
        </TokensProvider>,
      );
      expect(styleOf('inv').backgroundColor).toBe(p.background);
      expect(UNSAFE_getByProps({ name: 'chevron-back' }).props.color).toBe(p['primary-ink']);
    },
  );
});

describe('TextLink', () => {
  it('is a link in the link colour, with the “Explore →” chevron when asked', () => {
    render(
      <TextLink onPress={jest.fn()} chevron>
        Explore events
      </TextLink>,
    );
    const link = screen.getByRole('link', { name: 'Explore events' });
    expect(link).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByText('Explore events').props.style).color).toBe(
      palettes.light.link,
    );
  });

  it('keeps the 48px target — on native a text link stands alone, it is not inline', () => {
    render(<TextLink onPress={jest.fn()}>Show more</TextLink>);
    const link = screen.getByRole('link', { name: 'Show more' });
    expect(StyleSheet.flatten(link.props.style).minHeight).toBeGreaterThanOrEqual(48);
  });
});

describe('Section', () => {
  it('paints the band surface and announces its title as a heading', () => {
    render(
      <Section testID="s" surface="band" title="Upcoming events">
        {null}
      </Section>,
    );
    expect(styleOf('s').backgroundColor).toBe(palettes.light.band);
    expect(screen.getByRole('header', { name: 'Upcoming events' })).toBeTruthy();
  });

  it('switches text to the band foreground on a maroon section', () => {
    render(
      <Section testID="s" surface="primary" title="Join Marzi Circle">
        {null}
      </Section>,
    );
    expect(styleOf('s').backgroundColor).toBe(palettes.light.primary);
    expect(StyleSheet.flatten(screen.getByText('Join Marzi Circle').props.style).color).toBe(
      palettes.light['primary-band-foreground'],
    );
  });
});

describe('Badge and StatusChip', () => {
  it('puts a solid maroon pill over a photo', () => {
    render(
      <Badge testID="b" onMedia>
        This Saturday
      </Badge>,
    );
    expect(styleOf('b').backgroundColor).toBe(palettes.light.primary);
  });

  it('shows a status as tone colours AND words — never colour alone', () => {
    render(
      <StatusChip testID="c" tone="success">
        Approved
      </StatusChip>,
    );
    expect(styleOf('c').backgroundColor).toBe(tones.success.surface);
    expect(screen.getByText('Approved')).toBeTruthy();
  });
});

describe('ListRow', () => {
  it('is a named button with a chevron, never shorter than the list row height', () => {
    const onPress = jest.fn();
    render(
      <ListRow
        testID="r"
        title="Notifications"
        subtitle="Sounds, quiet hours"
        trailing="chevron"
        onPress={onPress}
      />,
    );
    fireEvent.press(screen.getByRole('button', { name: 'Notifications, Sounds, quiet hours' }));
    expect(onPress).toHaveBeenCalled();
    expect(styleOf('r').minHeight).toBeGreaterThanOrEqual(56);
  });

  it('is plain text, not a button, when it does nothing', () => {
    render(<ListRow title="Flat" meta="B-101" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('B-101')).toBeTruthy();
  });
});
