import { View } from 'react-native';

import type { SectionProps, SectionSurface } from '@marzi/ui-core';

import { Text } from './Text';
import { TextLink } from './TextLink';
import { useDesignSystem, type DesignSystem } from './useTokens';

function surface(ds: DesignSystem, s: SectionSurface): { bg: string; fg: string } {
  const c = ds.colors;
  switch (s) {
    case 'band':
      return { bg: c.band, fg: c['band-foreground'] };
    case 'band-subtle':
      return { bg: c['band-subtle'], fg: c.foreground };
    case 'primary':
      return { bg: c.primary, fg: c['primary-band-foreground'] };
    case 'emphasis':
      return { bg: c.emphasis, fg: c['emphasis-foreground'] };
    default:
      return { bg: c.background, fg: c.foreground };
  }
}

/**
 * A full-width section band — the website's rhythm of ivory, cream and maroon
 * bands. On `primary` / `emphasis` the title switches to the band foreground;
 * put `Button tone="inverse"` on them.
 */
export function Section({ children, surface: s = 'canvas', title, action, testID }: SectionProps) {
  const ds = useDesignSystem();
  const { bg, fg } = surface(ds, s);
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: bg,
        paddingVertical: ds.sizes.bandPaddingY,
        paddingHorizontal: ds.sizes.screenPadding,
        gap: ds.sizes.sectionGap,
      }}
    >
      {title || action ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          {title ? (
            <Text variant="title2" accessibilityRole="header" style={{ color: fg, flexShrink: 1 }}>
              {title}
            </Text>
          ) : null}
          {action ? (
            <TextLink onPress={action.onPress} chevron>
              {action.label}
            </TextLink>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}
