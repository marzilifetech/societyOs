import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import type { EmptyStateProps } from '@marzi/ui-core';

import { Button } from './Button';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** Nothing here yet — and what to do about it. Always offer the next step when there is one. */
export function EmptyState({
  title,
  body,
  icon = 'leaf-outline',
  action,
  testID,
}: EmptyStateProps) {
  const ds = useDesignSystem();
  return (
    <View
      testID={testID}
      style={{ alignItems: 'center', gap: 12, paddingVertical: ds.sizes.bandPaddingY }}
    >
      <View
        style={{
          width: ds.sizes.iconXl * 2,
          height: ds.sizes.iconXl * 2,
          borderRadius: ds.sizes.iconXl,
          backgroundColor: ds.colors.band,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons
          name={icon as ComponentProps<typeof Ionicons>['name']}
          size={ds.sizes.iconLg}
          color={ds.colors['primary-ink']}
        />
      </View>
      <Text variant="title3" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {body ? (
        <Text variant="body" tone="muted" style={{ textAlign: 'center' }}>
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button tone="outline" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}
