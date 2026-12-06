/**
 * The web primitives: what a keyboard user, a screen-reader user and a mouse
 * user each get from Button, IconButton, TextLink, Text, Heading, Card, Badge
 * and StatusChip.
 *
 * The rules being pinned: every control is a real button or link with a name;
 * a button never submits a form by accident; a loading button stays focused,
 * named and busy, and cannot submit twice; every size keeps the 48px (56px
 * large) target; a link without a destination is a button; type comes from
 * roles; a status is never colour alone.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type {
  BadgeProps,
  ButtonProps,
  CardProps,
  ComponentContract,
  HeadingProps,
  IconButtonProps,
  StatusChipProps,
  TextLinkProps,
  TextProps,
} from '@marzi/ui-core';

import { Badge, StatusChip } from './Badge';
import { Button } from './Button';
import { Card } from './Card';
import { Heading } from './Heading';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { TextLink } from './TextLink';

// Each renderer accepts its ui-core contract: a prop renamed on one side only
// is a compile error here.
const contracts: [
  ComponentContract<ButtonProps>,
  ComponentContract<IconButtonProps>,
  ComponentContract<TextLinkProps>,
  ComponentContract<TextProps>,
  ComponentContract<HeadingProps>,
  ComponentContract<CardProps>,
  ComponentContract<BadgeProps>,
  ComponentContract<StatusChipProps>,
] = [Button, IconButton, TextLink, Text, Heading, Card, Badge, StatusChip];
void contracts;

function Glyph() {
  return (
    <svg data-testid="glyph" viewBox="0 0 24 24">
      <path d="M4 12h16" />
    </svg>
  );
}

describe('Button', () => {
  it('is a button named by its label, and presses', async () => {
    const onPress = vi.fn();
    render(<Button onPress={onPress}>Save changes</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('never submits a form by accident: type="button" unless asked', async () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button onPress={() => undefined}>Cancel</Button>
        <Button type="submit">Save</Button>
      </form>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('while loading: busy, still focusable and named, and cannot submit twice', async () => {
    const onPress = vi.fn();
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading onPress={onPress}>
          Save
        </Button>
      </form>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    // Not `disabled`: that would drop keyboard focus mid-submit.
    expect(button).toBeEnabled();
    button.focus();
    expect(button).toHaveFocus();

    await userEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('when disabled, cannot be pressed', async () => {
    const onPress = vi.fn();
    render(
      <Button disabled onPress={onPress}>
        Send
      </Button>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('keeps the touch target at every size: 48px, and 56px when large', () => {
    render(
      <>
        <Button size="sm">Small</Button>
        <Button>Medium</Button>
        <Button size="lg">Large</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Small' })).toHaveClass('min-h-12');
    expect(screen.getByRole('button', { name: 'Medium' })).toHaveClass('min-h-12');
    expect(screen.getByRole('button', { name: 'Large' })).toHaveClass('min-h-14');
  });

  it('is a pill in the tone’s colours, and a className overrides the colour only', () => {
    render(
      <>
        <Button tone="primary">Primary</Button>
        <Button tone="destructive">Delete</Button>
        <Button className="bg-band">On a band</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Primary' })).toHaveClass(
      'rounded-pill',
      'bg-primary',
      'text-primary-foreground',
    );
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('bg-destructive');
    const band = screen.getByRole('button', { name: 'On a band' });
    expect(band).toHaveClass('bg-band', 'rounded-pill', 'min-h-12');
    expect(band).not.toHaveClass('bg-primary');
  });

  it('writes a maroon label in primary-ink, which stays readable in dark mode', () => {
    render(
      <>
        <Button tone="outline">Outline</Button>
        <Button tone="ghost">Ghost</Button>
        <Button tone="inverse">Inverse</Button>
      </>,
    );
    for (const name of ['Outline', 'Ghost', 'Inverse']) {
      expect(screen.getByRole('button', { name })).toHaveClass('text-primary-ink');
    }
  });

  it('hides its icon from screen readers; the label names the button', () => {
    render(<Button icon={<Glyph />}>Add resident</Button>);
    expect(screen.getByTestId('glyph').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Add resident' })).toBeInTheDocument();
  });

  it('asChild gives a link (a Next <Link>) the button look, without nesting a button', () => {
    render(
      <Button asChild tone="outline">
        <a href="/residents">Residents</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Residents' });
    expect(link).toHaveClass('rounded-pill', 'border-primary-ink');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('forwards its ref and passes trigger props through, so Radix triggers work', async () => {
    const ref = createRef<HTMLButtonElement>();
    const onClick = vi.fn();
    const onPress = vi.fn();
    render(
      <Button ref={ref} aria-expanded="true" onClick={onClick} onPress={onPress}>
        Menu
      </Button>,
    );
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('IconButton', () => {
  it('is named by its label; the glyph is decorative', async () => {
    const onPress = vi.fn();
    render(<IconButton icon={<Glyph />} accessibilityLabel="Close" onPress={onPress} />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('glyph').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('keeps the touch target however small the glyph: 48px, 56px when large', () => {
    render(
      <>
        <IconButton icon={<Glyph />} accessibilityLabel="Edit" onPress={() => undefined} />
        <IconButton
          icon={<Glyph />}
          accessibilityLabel="Delete"
          size="lg"
          onPress={() => undefined}
        />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Edit' })).toHaveClass('size-12');
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('size-14');
  });
});

describe('TextLink', () => {
  it('with a destination it is a link; without one, a button — a link must go somewhere', async () => {
    const onPress = vi.fn();
    render(
      <>
        <TextLink href="/events">All events</TextLink>
        <TextLink onPress={onPress}>Show more</TextLink>
      </>,
    );
    expect(screen.getByRole('link', { name: 'All events' })).toHaveAttribute('href', '/events');
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws the website’s “Explore →” chevron, hidden from screen readers', () => {
    render(
      <TextLink href="/events" chevron>
        Explore
      </TextLink>,
    );
    const link = screen.getByRole('link', { name: 'Explore' });
    const arrow = link.querySelector('[aria-hidden="true"]');
    expect(arrow).not.toBeNull();
    expect(arrow).toHaveClass('motion-safe:group-hover:translate-x-1');
  });

  it('asChild gives its child (a Next <Link>) the link look, chevron inside it', () => {
    // It used to wrap the child in a Fragment before handing it to Slot, so the
    // classes landed on the Fragment: a black link with its arrow outside it.
    render(
      <TextLink asChild chevron testID="see-all">
        <a href="/service-requests">See all</a>
      </TextLink>,
    );
    const link = screen.getByRole('link', { name: 'See all' });
    expect(link).toHaveClass('text-link', 'font-bold');
    expect(link).toHaveAttribute('data-testid', 'see-all');
    expect(link.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('opens another site in a new tab safely, and says that it will', () => {
    render(
      <TextLink href="https://example.com/help" external>
        Help centre
      </TextLink>,
    );
    const link = screen.getByRole('link', { name: /Help centre.*opens in a new tab/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });
});

describe('Text', () => {
  it('names a role, never a size', () => {
    render(
      <>
        <Text variant="title1">Dues</Text>
        <Text variant="caption">Updated today</Text>
        <Text variant="numeric">₹12,500</Text>
      </>,
    );
    expect(screen.getByText('Dues')).toHaveClass('text-title-1');
    expect(screen.getByText('Updated today')).toHaveClass('text-caption');
    expect(screen.getByText('₹12,500')).toHaveClass('text-numeric', 'tabular-nums');
  });

  it('is a paragraph by default and any text element on request', () => {
    render(
      <>
        <Text>Body copy</Text>
        <Text as="span">Inline</Text>
      </>,
    );
    expect(screen.getByText('Body copy').tagName).toBe('P');
    expect(screen.getByText('Inline').tagName).toBe('SPAN');
  });

  it('takes the colour around it unless a tone is given — text on a maroon band stays readable', () => {
    render(
      <>
        <Text>Inherits</Text>
        <Text tone="muted">Muted</Text>
        <Text tone="destructive">Overdue</Text>
      </>,
    );
    expect(screen.getByText('Inherits').className).not.toMatch(/\btext-(?!body\b)[a-z-]+/);
    expect(screen.getByText('Muted')).toHaveClass('text-muted-foreground');
    expect(screen.getByText('Overdue')).toHaveClass('text-tone-danger-ink');
  });

  it('clamps long text to a number of lines but keeps all of it in the page', () => {
    const long = 'A very long notice about the water supply. '.repeat(10);
    render(<Text numberOfLines={2}>{long}</Text>);
    const el = screen.getByText(long.trim());
    expect(el).toHaveClass('line-clamp-2');
    expect(el.textContent).toBe(long);
  });
});

describe('Heading', () => {
  it('is a heading at its level, sized by the matching title role', () => {
    render(<Heading level={2}>Quick actions</Heading>);
    const heading = screen.getByRole('heading', { level: 2, name: 'Quick actions' });
    expect(heading).toHaveClass('text-title-2');
  });

  it('draws the website’s underline accent as decoration only', () => {
    render(
      <Heading level={1} underline>
        Notices
      </Heading>,
    );
    const heading = screen.getByRole('heading', { level: 1, name: 'Notices' });
    expect(heading.querySelector('[aria-hidden="true"]')).toHaveClass('bg-primary');
  });
});

describe('Card', () => {
  it('is a plain surface when it does nothing', () => {
    render(<Card testID="card">Society rules</Card>);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByTestId('card')).toHaveClass('rounded-card', 'bg-card', 'shadow-card');
  });

  it('is one button, with a name, when the whole card does something', async () => {
    const onPress = vi.fn();
    render(
      <Card onPress={onPress} accessibilityLabel="Open the water notice">
        Water supply
      </Card>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Open the water notice' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('flat drops the shadow; tinted takes a status tone’s surface', () => {
    render(
      <>
        <Card variant="flat" testID="flat">
          Flat
        </Card>
        <Card variant="tinted" tint="success" testID="tinted">
          Paid
        </Card>
      </>,
    );
    expect(screen.getByTestId('flat')).not.toHaveClass('shadow-card');
    expect(screen.getByTestId('tinted')).toHaveClass(
      'bg-tone-success',
      'border-tone-success-border',
    );
  });
});

describe('Badge and StatusChip', () => {
  it('a status says itself in words, in its tone’s colours — never colour alone', () => {
    render(<StatusChip tone="warning">Pending approval</StatusChip>);
    const chip = screen.getByText('Pending approval');
    expect(chip.closest('[class*="bg-tone-warning"]')).toHaveClass('text-tone-warning-ink');
  });

  it('keeps a status on one line, so a narrow table column does not break “Checked out” in two', () => {
    render(<StatusChip tone="neutral">Checked out</StatusChip>);
    expect(screen.getByText('Checked out').closest('[class*="bg-tone-neutral"]')).toHaveClass(
      'whitespace-nowrap',
    );
  });

  it('a badge over a photo is the website’s solid maroon pill', () => {
    render(<Badge onMedia>Free entry</Badge>);
    expect(screen.getByText('Free entry').closest('.bg-primary')).toHaveClass(
      'text-primary-foreground',
      'rounded-pill',
    );
  });
});
