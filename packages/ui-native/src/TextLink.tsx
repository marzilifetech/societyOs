import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';

import type { TextLinkProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** A text link in the link colour; `chevron` adds the website's "Explore →". */
export function TextLink({ children, onPress, chevron = false, testID }: TextLinkProps) {
  const ds = useDesignSystem();
  return (
    <Tappable
      testID={testID}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={typeof children === 'string' ? children : undefined}
      hitSlop={8}
      style={[styles.row, { minHeight: ds.sizes.touchTargetSm }]}
      pressedStyle={styles.pressed}
    >
      <Text variant="label" style={{ color: ds.colors.link }}>
        {children}
      </Text>
      {chevron ? (
        <Ionicons name="chevron-forward" size={ds.sizes.iconSm} color={ds.colors.link} />
      ) : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  pressed: { opacity: 0.7 },
});
