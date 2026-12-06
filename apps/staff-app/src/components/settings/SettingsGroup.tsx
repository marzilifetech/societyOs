import { Ionicons } from '@expo/vector-icons';
import { Children, Fragment, isValidElement, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import { Card, Divider, Text, useDesignSystem } from '@marzi/ui-native';

/**
 * A titled card of settings rows with a divider between each, the way every
 * settings screen in the app groups them. Falsy children are skipped, so a
 * row can be conditional without leaving a stray divider.
 */
export function SettingsGroup({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: ReactNode;
}) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {title ? (
        <Text variant="overline" tone="muted" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <Card padding="none">
        {rows.map((row, i) => (
          <Fragment key={isValidElement(row) ? row.key : null}>
            {i > 0 ? <Divider /> : null}
            {row}
          </Fragment>
        ))}
      </Card>
      {footer ? (
        <Text variant="caption" tone="muted">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** The round glyph at the start of a settings row. */
export function RowIcon({
  icon,
  tone,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  tone?: StatusTone;
}) {
  const ds = useDesignSystem();
  const bg = tone ? ds.tones[tone].surface : ds.colors['band-subtle'];
  const fg = tone ? ds.tones[tone].ink : ds.colors['primary-ink'];
  return (
    <View style={[styles.icon, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={18} color={fg} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
