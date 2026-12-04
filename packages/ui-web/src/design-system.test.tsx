/**
 * Every component, in every tone, size and state, is built only from the
 * design system and passes WCAG 2.2 A/AA.
 *
 * The gallery below is rendered once and checked three ways:
 *  - every class it carries produces CSS under a theme holding ONLY the
 *    tokens (see test-support/design-system.ts) — so a Tailwind palette
 *    colour, a default size where a role exists, or a typo fails here;
 *  - no class types in a size or colour (`text-[13px]`, `bg-[#…]`);
 *  - axe finds no violations.
 *
 * A component added to the library is added to the gallery.
 */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Size, StatusTone, TextTone, TextVariant, Tone } from '@marzi/ui-core';

import { Badge, StatusChip } from './Badge';
import { Button } from './Button';
import { Card } from './Card';
import { Heading } from './Heading';
import { IconButton } from './IconButton';
import { Spinner } from './Spinner';
import { a11yViolations } from './test-support/a11y';
import {
  arbitraryValues,
  classesOutsideDesignSystem,
  renderedClasses,
} from './test-support/design-system';
import { Text } from './Text';
import { TextLink } from './TextLink';

const TONES: Tone[] = [
  'primary',
  'secondary',
  'outline',
  'inverse',
  'platform',
  'destructive',
  'ghost',
];
const SIZES: Size[] = ['sm', 'md', 'lg'];
const STATUS: StatusTone[] = ['info', 'progress', 'success', 'warning', 'danger', 'neutral'];
const VARIANTS: TextVariant[] = [
  'display',
  'title1',
  'title2',
  'title3',
  'headline',
  'body',
  'bodyStrong',
  'label',
  'caption',
  'overline',
  'numeric',
];
const TEXT_TONES: TextTone[] = [
  'default',
  'muted',
  'primary',
  'emphasis',
  'inverse',
  'link',
  'destructive',
  'success',
];

const noop = () => undefined;
function Glyph() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M4 12h16" />
    </svg>
  );
}

function Gallery() {
  return (
    <div>
      {[1, 2, 3].map((level) => (
        <Heading key={level} level={level as 1 | 2 | 3} underline={level === 1}>
          Heading {level}
        </Heading>
      ))}

      {TONES.flatMap((tone) =>
        SIZES.map((size) => (
          <Button key={`${tone}-${size}`} tone={tone} size={size} onPress={noop}>
            {`Save ${tone} ${size}`}
          </Button>
        )),
      )}
      <Button loading onPress={noop}>
        Saving
      </Button>
      <Button disabled onPress={noop}>
        Unavailable
      </Button>
      <Button fullWidth icon={<Glyph />} iconPosition="trailing" onPress={noop}>
        Continue
      </Button>
      <Button asChild tone="inverse">
        <a href="/join">Join the community</a>
      </Button>

      {TONES.flatMap((tone) =>
        SIZES.map((size) => (
          <IconButton
            key={`${tone}-${size}`}
            icon={<Glyph />}
            accessibilityLabel={`Close ${tone} ${size}`}
            tone={tone}
            size={size}
            onPress={noop}
          />
        )),
      )}

      <TextLink href="/notices">Notices</TextLink>
      <TextLink href="/events" chevron>
        Explore events
      </TextLink>
      <TextLink onPress={noop}>Show more</TextLink>
      <TextLink href="https://example.com/help" external>
        Help centre
      </TextLink>

      {VARIANTS.map((variant) => (
        <Text key={variant} variant={variant}>
          {variant}
        </Text>
      ))}
      {TEXT_TONES.map((tone) => (
        <Text key={tone} tone={tone}>
          {tone}
        </Text>
      ))}
      <Text numberOfLines={2}>Two lines at most</Text>
      <Text numberOfLines={9}>Nine lines at most</Text>

      {(['none', 'sm', 'md', 'lg'] as const).map((padding) => (
        <Card key={padding} padding={padding}>
          {padding}
        </Card>
      ))}
      <Card variant="flat">Flat</Card>
      {STATUS.map((tint) => (
        <Card key={tint} variant="tinted" tint={tint}>
          {tint}
        </Card>
      ))}
      <Card onPress={noop} accessibilityLabel="Open the notice">
        Pressable
      </Card>

      {STATUS.map((tone) => (
        <StatusChip key={tone} tone={tone}>
          {tone}
        </StatusChip>
      ))}
      {[...STATUS, 'primary' as const].map((tone) => (
        <Badge key={tone} tone={tone}>
          {tone}
        </Badge>
      ))}
      <Badge onMedia>Free entry</Badge>

      <Spinner />
      <Spinner label="Loading residents" />
    </div>
  );
}

describe('the design system, component by component', () => {
  it('uses only classes the tokens define', async () => {
    const { container } = render(<Gallery />);
    await expect(classesOutsideDesignSystem(renderedClasses(container))).resolves.toEqual([]);
  });

  it('never types in a size or a colour', () => {
    const { container } = render(<Gallery />);
    expect(arbitraryValues(renderedClasses(container))).toEqual([]);
  });

  it('passes WCAG 2.2 A/AA', async () => {
    const { container } = render(<Gallery />);
    await expect(a11yViolations(container)).resolves.toEqual([]);
  });
});
