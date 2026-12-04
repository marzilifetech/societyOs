import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import type { ErrorStateProps } from '@marzi/ui-core';

import { Button } from './Button';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

const COPY = {
  offline: {
    title: 'You’re offline',
    body: 'Check your internet connection. We’ll show the latest as soon as you’re back.',
    icon: 'cloud-offline-outline',
  },
  error: {
    title: 'Couldn’t load this',
    body: 'Something went wrong on our side. Please try again.',
    icon: 'alert-circle-outline',
  },
} as const;

/** A load that failed — said plainly, never as an empty list, with a way to try again. */
export function ErrorState({ title, body, onRetry, offline = false, testID }: ErrorStateProps) {
  const ds = useDesignSystem();
  const copy = COPY[offline ? 'offline' : 'error'];
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={{ alignItems: 'center', gap: 12, paddingVertical: ds.sizes.bandPaddingY }}
    >
      <Ionicons name={copy.icon} size={ds.sizes.iconXl} color={ds.colors['muted-foreground']} />
      <Text variant="title3" style={{ textAlign: 'center' }}>
        {title ?? copy.title}
      </Text>
      <Text variant="body" tone="muted" style={{ textAlign: 'center' }}>
        {body ?? copy.body}
      </Text>
      {onRetry ? <Button onPress={onRetry}>Try again</Button> : null}
    </View>
  );
}
